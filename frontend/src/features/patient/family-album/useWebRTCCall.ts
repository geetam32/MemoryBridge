import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../../lib/api/client';
import type { CallStatus, FamilyCallSession, FamilyCallSignal, FamilyMember } from '../../../types';

export type WebRTCCallState = 'idle' | CallStatus;

interface UseWebRTCCallOptions {
  role: 'patient' | 'caregiver';
  sessionId?: string | null;
  patientId?: string | null;
  token?: string;
}

interface StartCallApiResponse {
  call: FamilyCallSession;
  iceServers: RTCIceServer[];
}

interface PollCallApiResponse {
  call: FamilyCallSession;
  signals: FamilyCallSignal[];
}

const CALL_TIMEOUT_MS = 45_000;

export function useWebRTCCall({ role, sessionId, patientId, token = '' }: UseWebRTCCallOptions) {
  const [callState, setCallState] = useState<WebRTCCallState>('idle');
  const [activeMember, setActiveMember] = useState<Pick<FamilyMember, 'id' | 'preferred_name' | 'relationship' | 'photo_url'> | null>(null);
  const [callId, setCallId] = useState<string | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callIdRef = useRef<string | null>(null);
  const lastSignalAtRef = useRef<string | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const pollTimerRef = useRef<number | null>(null);
  const timeoutTimerRef = useRef<number | null>(null);

  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const baseUrl = useCallback(
    (subpath: string) => {
      if (sessionId) {
        return `/api/v1/sessions/${sessionId}/calls${subpath}${tokenQs}`;
      }
      if (patientId) {
        return `/api/v1/patients/${patientId}/calls${subpath}`;
      }
      return null;
    },
    [sessionId, patientId, tokenQs],
  );

  const cleanupMediaAndPeer = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (timeoutTimerRef.current !== null) {
      window.clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // Ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setMicMuted(false);
    setCameraOff(false);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMediaAndPeer();
    };
  }, [cleanupMediaAndPeer]);

  const sendSignal = useCallback(
    async (targetCallId: string, signalType: FamilyCallSignal['signal_type'], payload: Record<string, unknown>) => {
      const url = baseUrl(`/${targetCallId}/signal`);
      if (!url) return;
      const roleParam = !sessionId && patientId ? `${url.includes('?') ? '&' : '?'}sender_role=${role}` : '';
      await apiRequest(`${url}${roleParam}`, {
        method: 'POST',
        body: JSON.stringify({ signal_type: signalType, payload }),
      });
    },
    [baseUrl, sessionId, patientId, role],
  );

  const updateStatus = useCallback(
    async (targetCallId: string, status: CallStatus, endReason?: string) => {
      const url = baseUrl(`/${targetCallId}`);
      if (!url) return;
      await apiRequest(url, {
        method: 'PATCH',
        body: JSON.stringify({ status, end_reason: endReason }),
      }).catch(() => {});
    },
    [baseUrl],
  );

  const createPeerConnection = useCallback(
    (iceServers: RTCIceServer[], stream: MediaStream, targetCallId: string) => {
      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (ev) => {
        ev.streams[0]?.getTracks().forEach((t) => remote.addTrack(t));
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendSignal(targetCallId, 'ice_candidate', ev.candidate.toJSON() as Record<string, unknown>).catch(() => {});
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setCallState('connected');
          if (timeoutTimerRef.current !== null) {
            window.clearTimeout(timeoutTimerRef.current);
            timeoutTimerRef.current = null;
          }
        } else if (pc.connectionState === 'failed') {
          setCallState('failed');
          updateStatus(targetCallId, 'failed', 'webrtc_connection_failed');
          cleanupMediaAndPeer();
        }
      };

      return pc;
    },
    [sendSignal, updateStatus, cleanupMediaAndPeer],
  );

  const startPolling = useCallback(
    (targetCallId: string) => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }

      const pollOnce = async () => {
        const base = baseUrl(`/${targetCallId}`);
        if (!base) return;
        const afterQs = lastSignalAtRef.current
          ? `${base.includes('?') ? '&' : '?'}after=${encodeURIComponent(lastSignalAtRef.current)}`
          : '';
        try {
          const data = await apiRequest<PollCallApiResponse>(`${base}${afterQs}`);
          const remoteStatus = data.call.status;
          if (['declined', 'unavailable', 'ended', 'failed'].includes(remoteStatus)) {
            setCallState(remoteStatus);
            cleanupMediaAndPeer();
            return;
          }
          if (remoteStatus === 'ringing' || remoteStatus === 'connected') {
            setCallState((prev) => (prev === 'connected' ? 'connected' : remoteStatus));
          }

          for (const sig of data.signals) {
            if (processedSignalsRef.current.has(sig.id)) continue;
            processedSignalsRef.current.add(sig.id);
            lastSignalAtRef.current = sig.created_at;
            if (sig.sender_role === role) continue;

            const pc = pcRef.current;
            if (sig.signal_type === 'answer' && pc && pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
              setCallState('connected');
            } else if (sig.signal_type === 'offer' && pc && pc.signalingState === 'stable') {
              await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await sendSignal(targetCallId, 'answer', { type: answer.type, sdp: answer.sdp });
              await updateStatus(targetCallId, 'connected');
              setCallState('connected');
            } else if (sig.signal_type === 'ice_candidate' && pc) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(sig.payload as unknown as RTCIceCandidateInit));
              } catch {
                // Ignore late ICE candidates
              }
            } else if (sig.signal_type === 'hangup') {
              setCallState('ended');
              cleanupMediaAndPeer();
              return;
            }
          }
        } catch {
          // Transient polling errors ignored
        }
      };

      pollTimerRef.current = window.setInterval(pollOnce, 1200);
      pollOnce();
    },
    [baseUrl, role, sendSignal, updateStatus, cleanupMediaAndPeer],
  );

  const requestUserMedia = async (): Promise<MediaStream | null> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPermissionError('Video calling is not supported in this browser.');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      setLocalStream(stream);
      return stream;
    } catch {
      setPermissionError('Camera or microphone permission was declined or unavailable.');
      return null;
    }
  };

  const startCall = async (member: FamilyMember) => {
    setPermissionError(null);
    setActiveMember(member);
    setCallState('calling');
    processedSignalsRef.current.clear();
    lastSignalAtRef.current = null;

    const stream = await requestUserMedia();
    if (!stream) {
      setCallState('failed');
      return;
    }

    const createUrl = baseUrl('');
    if (!createUrl) {
      setCallState('unavailable');
      cleanupMediaAndPeer();
      return;
    }

    try {
      const res = await apiRequest<StartCallApiResponse>(createUrl, {
        method: 'POST',
        body: JSON.stringify({ family_member_id: member.id }),
      });
      const newCallId = res.call.id;
      callIdRef.current = newCallId;
      setCallId(newCallId);

      const pc = createPeerConnection(res.iceServers, stream, newCallId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal(newCallId, 'offer', { type: offer.type, sdp: offer.sdp });
      setCallState('ringing');
      await updateStatus(newCallId, 'ringing');
      startPolling(newCallId);

      timeoutTimerRef.current = window.setTimeout(() => {
        setCallState((curr) => {
          if (curr === 'calling' || curr === 'ringing') {
            updateStatus(newCallId, 'unavailable', 'no_answer_timeout');
            cleanupMediaAndPeer();
            return 'unavailable';
          }
          return curr;
        });
      }, CALL_TIMEOUT_MS);
    } catch {
      setCallState('unavailable');
      cleanupMediaAndPeer();
    }
  };

  const acceptIncomingCall = async (incoming: FamilyCallSession) => {
    setPermissionError(null);
    setActiveMember({
      id: incoming.family_member_id,
      preferred_name: incoming.family_member_name || 'Family Member',
      relationship: incoming.family_member_relationship || '',
      photo_url: null,
    });
    setCallState('calling');
    processedSignalsRef.current.clear();
    lastSignalAtRef.current = null;

    const stream = await requestUserMedia();
    if (!stream) {
      setCallState('failed');
      return;
    }

    const iceUrl = baseUrl('/ice-config');
    if (!iceUrl) return;
    try {
      const iceRes = await apiRequest<{ iceServers: RTCIceServer[] }>(iceUrl);
      callIdRef.current = incoming.id;
      setCallId(incoming.id);
      createPeerConnection(iceRes.iceServers, stream, incoming.id);
      startPolling(incoming.id);
    } catch {
      setCallState('failed');
      cleanupMediaAndPeer();
    }
  };

  const declineIncomingCall = async (incomingCallId: string) => {
    await updateStatus(incomingCallId, 'declined', 'caregiver_declined');
  };

  const endCall = async () => {
    const activeId = callIdRef.current;
    if (activeId) {
      await sendSignal(activeId, 'hangup', {}).catch(() => {});
      await updateStatus(activeId, 'ended', 'user_ended');
    }
    cleanupMediaAndPeer();
    setCallState('ended');
  };

  const dismissCallModal = () => {
    cleanupMediaAndPeer();
    setCallId(null);
    setActiveMember(null);
    setPermissionError(null);
    setCallState('idle');
  };

  const toggleMic = () => {
    const tracks = localStreamRef.current?.getAudioTracks() ?? [];
    const next = !micMuted;
    tracks.forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  };

  const toggleCamera = () => {
    const tracks = localStreamRef.current?.getVideoTracks() ?? [];
    const next = !cameraOff;
    tracks.forEach((t) => {
      t.enabled = !next;
    });
    setCameraOff(next);
  };

  return {
    callId,
    callState,
    activeMember,
    permissionError,
    localStream,
    remoteStream,
    micMuted,
    cameraOff,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    endCall,
    dismissCallModal,
    toggleMic,
    toggleCamera,
  };
}
