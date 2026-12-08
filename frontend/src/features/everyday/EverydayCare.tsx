import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api/client';
import { useMemoriesQuery } from '../../lib/api/hooks';
import { useActivePatient } from '../caregiver/patient-profile/useActivePatient';
import { useAppContext } from '../../app/providers';
import './everyday.css';

const kinds = {
  event: ['What happened today?', 'ఈ రోజు ఏమి జరిగింది?'],
  object: ['Find my things', 'నా వస్తువులు'],
  handover: ['What worked last visit', 'గత సందర్శన గమనికలు'],
  routine: ['Routines and activities', 'రోజువారీ కార్యక్రమాలు'],
  cover: ['Ask someone to cover', 'సహాయం అడగండి'],
  appointment: ['Questions for my next visit', 'డాక్టర్ కోసం ప్రశ్నలు'],
  preference: ['Comfort and preferences', 'ఇష్టాలు'],
} as const;
export type Kind = keyof typeof kinds;
export interface Entry {
  id: string; kind: Kind; title: string; detail: string; aliases: string;
  memory_id: string | null; author_name: string; created_at: string; accepted_name: string | null;
}
export function EverydayCare() {
  const {activePatientId} = useActivePatient();
  const [params] = useSearchParams();
  const requested = params.get('kind') || 'event';
  if (!activePatientId) return <Link to="/caregiver/patient">Select a profile / ప్రొఫైల్ ఎంచుకోండి</Link>;
  return <CareBoard key={activePatientId + requested} patient={activePatientId} initial={Object.prototype.hasOwnProperty.call(kinds, requested) ? requested as Kind : 'event'}/>;
}
function CareBoard({patient, initial}: {patient: string; initial: Kind}) {
  const {language} = useAppContext();
  const te = language === 'te';
  const [editing, setEditing] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>(initial);
  const [title,setTitle] = useState('');
  const [detail,setDetail] = useState('');
  const [aliases,setAliases] = useState('');
  const [memory,setMemory] = useState('');
  const routineKey = `memora-routine-${patient}-${new Date().toISOString().slice(0, 10)}`;
  const [routineState, setRoutineState] = useState<Record<string, 'now' | 'later' | 'skip'>>(() => {
    try {
      const raw = localStorage.getItem(routineKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const setRoutineStatus = (id: string, status: 'now' | 'later' | 'skip') => {
    const next = { ...routineState, [id]: status };
    setRoutineState(next);
    try {
      localStorage.setItem(routineKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };
  const path = '/api/v1/patients/' + patient + '/everyday';
  const cache = useQueryClient();
  const rows = useQuery({queryKey:[path], queryFn:()=>apiRequest<Entry[]>(path)});
  const memories = useMemoriesQuery(patient, {approval_status:'approved'});
  const action = useMutation({
    mutationFn: (request:{suffix?:string; method:string; body?:object}) => apiRequest(path+(request.suffix || ''), {
      method: request.method, body: request.body ? JSON.stringify(request.body) : undefined,
    }),
    onSuccess: async () => {await cache.invalidateQueries({queryKey:[path]});},
  });
  function clear() {setEditing(null);setTitle(''); setDetail(''); setAliases(''); setMemory('');}
  function save(e:FormEvent) {
    e.preventDefault();
    action.mutate({
      method: editing ? 'PATCH' : 'POST', suffix: editing ? '/' + editing : undefined,
      body: {kind,title,detail,aliases,memory_id:memory || null},
    }, {onSuccess:clear});
  }
  const visible = rows.data?.filter(row=>row.kind === kind) || [];
  return <section className="careboard">
    <h1>{te?'రోజువారీ సంరక్షణ':'Everyday care'}</h1>
    <div className="choices">{(Object.keys(kinds) as Kind[]).map(k=><button key={k} aria-pressed={kind===k} onClick={()=>{clear();setKind(k);}}>{kinds[k][te?1:0]}</button>)}</div>
    <h2>{kinds[kind][te?1:0]}</h2>
    {kind==='event' && <button disabled={action.isPending} onClick={()=>action.mutate({method:'POST',body:{kind,title:te?'టీ తాగారు':'Had tea'}})}>{te?'టీ తాగినట్లు నమోదు చేయండి':'Record tea now'}</button>}
    <form onSubmit={save} className="careform">
      <label>{kind==='object'?(te?'వస్తువు పేరు':'Object name'):(te?'శీర్షిక':'Title')}<input required maxLength={150} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label>{kind==='object'?(te?'సాధారణంగా ఉంచే చోటు':'Usual place'):(te?'వివరాలు':'Details')}<textarea required={kind==='object'} maxLength={1500} value={detail} onChange={e=>setDetail(e.target.value)}/></label>
      {kind==='object' && <label>{te?'ఇంట్లో ఉపయోగించే పేర్లు':'Family names or what it does'}<input value={aliases} maxLength={300} onChange={e=>setAliases(e.target.value)}/></label>}
      {!editing && <label>{te?'జ్ఞాపకాన్ని జతచేయండి':'Attach an approved memory'}<select value={memory} onChange={e=>setMemory(e.target.value)}><option value="">—</option>{memories.data?.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>}
      <button disabled={action.isPending}>{te?'సేవ్ చేయండి':editing?'Save correction':'Save entry'}</button>
      {editing && <button type="button" onClick={clear}>{te?'రద్దు':'Cancel correction'}</button>}
    </form>
    {(rows.error || action.error) && <p role="alert">{(action.error || rows.error)?.message}</p>}
    {rows.isLoading && <p role="status">…</p>}
    {visible.map(row=><article className="visitcard" key={row.id}><h3>{row.title}</h3><p>{row.detail}</p><small>{row.author_name} · {new Date(row.created_at).toLocaleString()}</small>
      {row.memory_id && <Link to={'/caregiver/memories/'+row.memory_id}>{te?'జ్ఞాపకం తెరవండి':'Open attached memory'}</Link>}
      {kind==='event' && <button onClick={()=>{setEditing(row.id);setTitle(row.title);setDetail(row.detail);}}>{te?'సరిచేయండి':'Correct entry'}</button>}
      {kind==='routine' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {(['now', 'later', 'skip'] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={routineState[row.id] === status}
              onClick={() => setRoutineStatus(row.id, status)}
            >
              {status === 'now'
                ? te ? 'ఇప్పుడు' : 'Now'
                : status === 'later'
                  ? te ? 'తర్వాత' : 'Later'
                  : te ? 'ఈ రోజు వద్దు' : 'Skip today'}
            </button>
          ))}
        </div>
      )}
      {kind==='cover' && (row.accepted_name?<p>{row.accepted_name} ✓</p>:<button disabled={action.isPending} onClick={()=>action.mutate({suffix:'/'+row.id+'/accept',method:'POST'})}>{te?'నేను సహాయపడతాను':'I can help'}</button>)}
      <button disabled={action.isPending} onClick={()=>{if(window.confirm(te?'ఈ నమోదును తొలగించాలా?':'Remove this entry?')) action.mutate({suffix:'/'+row.id,method:'DELETE'});}}>{te?'తొలగించు':'Remove'}</button>
    </article>)}
  </section>;
}
