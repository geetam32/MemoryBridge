import { useEffect, useRef } from 'react';

const vertex = `#version 300 es
out vec2 point;
void main(){
  point = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(point, 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 point;
out vec4 pixel;
uniform sampler2D photo;
uniform vec2 tilt;

float softbox(vec2 p, vec2 size, float feather) {
  vec2 d = abs(p) - size;
  return 1. - smoothstep(-feather, feather, max(d.x,d.y));
}

void main(){
  vec2 p = point * 1.01;
  float r = length(p);
  if (r > 1.) discard;
  vec3 n = vec3(p, sqrt(max(0., 1.-r*r)));
  vec3 view = vec3(0.,0.,-1.);
  vec3 ray = refract(view,n,1./1.42);
  vec3 exitPoint = n - 2.*dot(n,ray)*ray;
  vec3 outRay = refract(ray,-exitPoint,1.42);

  // Refract a mint studio environment through both sides of the glass.
  float horizon = outRay.y + .25*exitPoint.y + .08*tilt.y;
  vec3 col = mix(vec3(.51,.85,.79),vec3(.98,1.,.96),smoothstep(-.74,.2,horizon));
  col = mix(col,vec3(.13,.58,.57), smoothstep(.2,.86,horizon)*.75);
  col += .19*exp(-55.*pow(abs(horizon-.18),2.));
  col -= vec3(.19,.10,.08)*smoothstep(.6,1.,r);

  // Intersect the inside ray with the tilted photograph.
  vec3 normal = normalize(vec3(.14+tilt.x*.32, -.12+tilt.y*.26, 1.));
  vec3 right = normalize(cross(vec3(0.,1.,0.),normal));
  vec3 up = cross(normal,right);
  vec3 center = vec3(tilt*.055,.18);
  vec3 hit = n + ray*dot(center-n,normal)/dot(ray,normal)-center;
  float a = .14+.06*tilt.x;
  vec2 q = mat2(cos(a),-sin(a),sin(a),cos(a))*vec2(dot(hit,right),dot(hit,up));
  vec2 frame = vec2(.51,.40);
  col *= 1. - .26*softbox(q+vec2(-.01,.055),frame,.087);
  col = mix(col,vec3(1.,.987,.953),softbox(q,frame,.003));
  vec2 imageSize = vec2(.478,.336);
  q.y -= .028;
  vec2 uv = .5+.5*q/imageSize;
  col = mix(col,texture(photo,vec2(uv.x,1.-uv.y)).rgb,softbox(q,imageSize,.002));

  // Reflected softboxes and edge highlights.
  vec3 refl = reflect(view,n);
  float rim = pow(1.-n.z, 2.);
  col = mix(col,vec3(.025,.29,.32),.68*smoothstep(.90,.997,r));
  col += vec3(.36,.45,.43)*exp(-pow(abs(r-.937)*75.,2.))*(.54+.44*sin(4.*atan(p.y,p.x)));
  col = mix(col,vec3(.97,1.,1.),rim*.98);
  vec2 light = refl.xy - tilt*.13;
  vec2 windowUV = mat2(.8,-.6,.6,.8)*light;
  float shine = softbox(windowUV-vec2(-.08,.943),vec2(.345,.043),.055);
  shine += .48*softbox(windowUV-vec2(-.07,.821),vec2(.31,.012),.016);
  shine *= smoothstep(.18,.52,n.z);
  shine += .68*softbox(light-vec2(.79,.18),vec2(.027,.28),.035)*smoothstep(.05,.36,n.z);
  shine += .68*exp(-100.*dot(light-vec2(.15,-.96),light-vec2(.15,-.96)));
  col = mix(col,vec3(1.),clamp(shine,0.,.73));
  col += vec3(.12,.15,.15)*pow(max(0.,dot(refl,normalize(vec3(-.7,.9,.4)))),7.);
  pixel = vec4(col,1.-smoothstep(.992,1.,r));
}`;

function createScene(gl: WebGL2RenderingContext, image: HTMLImageElement) {
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { gl.deleteProgram(program); return; }
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
  gl.useProgram(program);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const tilt = gl.getUniformLocation(program, 'tilt');
  return {
    draw(x: number, y: number) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(tilt, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() { gl.deleteProgram(program); gl.deleteTexture(texture); },
  };
}

export function GlassMemory() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const print = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const image = print.current;
    if (!el || !image || typeof WebGL2RenderingContext === 'undefined') return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let scene: ReturnType<typeof createScene>;
    let frame = 0;
    let visible = false;
    let x = 0, y = 0, targetX = 0, targetY = 0;

    function render() {
      frame = 0;
      if (!el || !image || !visible || !image.naturalWidth) return;
      if (!scene) {
        const gl = el.getContext('webgl2', { premultipliedAlpha: false });
        if (!gl) return;
        scene = createScene(gl, image);
        if (!scene) return;
        el.dataset.ready = 'true';
        x = motion.matches ? 0 : -1;
      }
      x += (targetX-x)*.095;
      y += (targetY-y)*.095;
      scene.draw(x,y);
      if (Math.abs(targetX-x)+Math.abs(targetY-y) > .002) schedule();
    }
    function schedule() {
      if (!frame && visible) frame = requestAnimationFrame(render);
    }
    function move(e: PointerEvent) {
      if (motion.matches || e.pointerType !== 'mouse' || !el) return;
      const rect = el.getBoundingClientRect();
      targetX = (e.clientX - rect.left) / rect.width * 2 - 1;
      targetY = 1 - (e.clientY - rect.top) / rect.height * 2;
      schedule();
    }
    function reset() {
      targetX = targetY = 0;
      if (motion.matches) x = y = 0;
      schedule();
    }
    function lost(e: Event) {
      e.preventDefault();
      scene = undefined;
      if (el) delete el.dataset.ready;
    }
    const bounds = new ResizeObserver(() => {
      el.width = el.height = Math.min(1200, Math.round(el.clientWidth * Math.max(1.5, devicePixelRatio)));
      schedule();
    });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    bounds.observe(el);
    observer.observe(el);
    image.addEventListener('load',schedule);
    el.addEventListener('pointermove',move);
    el.addEventListener('pointerleave',reset);
    el.addEventListener('webglcontextlost',lost);
    el.addEventListener('webglcontextrestored',schedule);
    motion.addEventListener('change',reset);
    return () => {
      cancelAnimationFrame(frame);
      bounds.disconnect();
      observer.disconnect();
      image.removeEventListener('load',schedule);
      el.removeEventListener('pointermove',move);
      el.removeEventListener('pointerleave',reset);
      el.removeEventListener('webglcontextlost',lost);
      el.removeEventListener('webglcontextrestored',schedule);
      motion.removeEventListener('change',reset);
      scene?.dispose();
    };
  }, []);

  return (
    <div className="privacy-globe">
      <canvas ref={canvas} />
      <img ref={print} alt="" src="/demo-images/family.png" loading="lazy" />
    </div>
  );
}
