// Surfaces, and the one shader patch they all share.
import * as THREE from 'three';
export const SH = { spec: { value: 1 } };
// name: [colour, metalness, roughness, extras]. grain = how much roughness and tone wander.
const L = {
  gold: ['#b2986a', .72, .31, { clearcoat: .8, clearcoatRoughness: .09, grain: .05 }],
  goldDisc: ['#b2986a', .7, .4, { grain: .06 }],
  black: ['#121315', 0, .5, { grain: .25 }], blackGloss: ['#07080a', 0, .12, { clearcoat: 1, clearcoatRoughness: .04 }], inner: ['#1a1b1d', 0, .72, { grain: .2 }],
  rubber: ['#151516', 0, .78, { grain: .5 }], tread: ['#1b1b1c', 0, .9, { grain: .7 }],
  cast: ['#9a9ea3', .92, .52, { grain: .55, bump: 1 }], machined: ['#d3d6d9', 1, .2, { grain: .15 }], alu: ['#b9bdc2', 1, .3, { grain: .2 }], steel: ['#565b61', .9, .42, { grain: .35 }], ring: ['#3b4048', .55, .42, { grain: .3 }], bolt: ['#c9ccd0', 1, .24, {}], boltDark: ['#2c2d30', .9, .35, {}], zinc: ['#c9a646', .9, .32, { grain: .2 }],
  disc: ['#8d9196', 1, .3, { grain: .3 }], tray: ['#1c1e22', .35, .5, { grain: .3 }],
  cell: ['#c6cace', .96, .22, { grain: .12 }], cellTop: ['#e4e6e8', .9, .3, {}], lavender: ['#8a74bd', .12, .36, { clearcoat: .4, clearcoatRoughness: .2, grain: .18 }], orange: ['#f0590f', 0, .38, { clearcoat: .3, clearcoatRoughness: .2 }], copper: ['#c8794a', 1, .24, { grain: .15 }],
  white: ['#c4c2bb', 0, .5, { grain: .15 }], blue: ['#2f7fd8', 0, .4, {}], green: ['#1c6b45', 0, .45, { grain: .2 }], yellow: ['#f0c419', 0, .45, {}],
  leather: ['#3a302d', 0, .46, { grain: .5, bump: .7, sheen: .3 }], leatherLight: ['#8d857f', 0, .5, { grain: .4, bump: .7 }], carpet: ['#17171a', 0, .98, { grain: .9, bump: 1.4 }], trim: ['#8f8a82', 0, .55, { grain: .2 }], headliner: ['#24252a', 0, .95, { grain: .5 }],
  glass: ['#06090c', 0, .03, { transparent: true, opacity: .74, clearcoat: 1, clearcoatRoughness: .01 }], clear: ['#9fb0b8', 0, .04, { transparent: true, opacity: .28, clearcoat: 1 }],
  lampW: ['#dfe9f5', 0, .2, { glow: '#f1f6ff', lamp: 1 }], lampR: ['#5b0508', 0, .15, { glow: '#ff1410', lamp: 1, clearcoat: 1 }], amber: ['#e27a10', 0, .2, { clearcoat: 1 }], screen: ['#05070a', 0, .1, { glow: '#ffffff', lamp: 1, clearcoat: 1 }],
};
const noise = `float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const must = (s, a, b) => { if (!s.includes(a)) throw Error('three.js changed: cannot find ' + a.slice(0, 50)); return s.replaceAll(a, b); };
export function patch(m, { grain = 0, bump = 0, floor = false } = {}) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uRoom = SH.room ??= { value: new THREE.Vector4(0, 0, 0, 0) };
    s.vertexShader = must(must(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vWp;'), '#include <project_vertex>', '#include <project_vertex>\nvO=position; { vec4 q=vec4(transformed,1.);\n#ifdef USE_BATCHING\nq=batchingMatrix*q;\n#endif\nvWp=(modelMatrix*q).xyz; }');
    let f = s.fragmentShader; const C = THREE.ShaderChunk;
    let pars = must(C.lights_physical_pars_fragment, 'reflectedLight.directSpecular += irradiance *', 'reflectedLight.directSpecular += gSun * irradiance *');
    pars = must(pars, 'clearcoatSpecularDirect += ccIrradiance', 'clearcoatSpecularDirect += gSun * ccIrradiance');
    let begin = must(C.lights_fragment_begin, 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); gSun = UNROLLED_LOOP_INDEX == 0 ? .5 : 0.; gIn = directLight.color;');
    begin = begin.replace(/(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]+;)/, (a) => a + '\n{ float v = directLight.color.g / max( gIn.g, 1e-5 ); if ( UNROLLED_LOOP_INDEX == 0 ) gV0 = v; else gV1 = dot( geometryNormal, directLight.direction ) > .02 ? v : .75; }');
    if (!begin.includes('gV0 = v')) throw Error('three.js changed: shadows');
    f = must(f, '#include <common>', `#include <common>\nvarying vec3 vO; varying vec3 vWp; uniform vec4 uRoom; float gSun=1., gV0=1., gV1=1.; vec3 gIn; ${noise}`);
    f = must(f, '#include <lights_physical_pars_fragment>', pars); f = must(f, '#include <lights_fragment_begin>', begin);
    f = must(f, '#include <lights_fragment_end>', 'float occ = mix( .12, 1., gV1 );\n#if defined( RE_IndirectSpecular )\nradiance *= occ; clearcoatRadiance *= mix( .3, 1., gV1 );\nirradiance *= .55 * occ;\n#endif\n#include <lights_fragment_end>');
    if (grain) f = must(f, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ float a = vn( vO * 9. ) * .45 + vn( vO * 61. ) * .2 + vn( vO * 420. ) * .35 - .5; roughnessFactor = clamp( roughnessFactor * ( 1. + a * ${(grain * 1.4).toFixed(3)} ), .03, 1. ); diffuseColor.rgb *= 1. + a * ${(grain * .16).toFixed(3)}; }`);
    if (bump) f = must(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 p = vO * 420.; float e = .6, n0 = vn( p ); vec3 g = vec3( vn( p + vec3( e, 0, 0 ) ), vn( p + vec3( 0, e, 0 ) ), vn( p + vec3( 0, 0, e ) ) ) - n0; float k = ${(bump * .16).toFixed(3)} / ( 1. + 900. * length( fwidth( vO ) ) ); normal = normalize( normal - k * g ); }`);
    if (floor) f = must(f, '#include <opaque_fragment>', `float r = length( ( vWp.xz - uRoom.xy ) * vec2( .8, 1. ) ); vec3 lit = mix( vec3( .80, .81, .825 ), vec3( .56, .55, .59 ), smoothstep( 2.6, 11., r ) ); lit = mix( lit, vec3( .86, .855, .87 ), smoothstep( 11., 40., r ) * uRoom.w );
      vec3 dark = vec3( .021, .029, .088 ) * mix( .4, 1.45, gV1 ); outgoingLight = mix( dark * ( .5 + .6 * lit.g ), lit * mix( .8, 1.05, gV1 ), gV0 );
      outgoingLight = mix( outgoingLight, vec3( .86, .855, .87 ), smoothstep( 16., 60., r ) * uRoom.w ); // meets the backdrop, so no horizon line shows\n#include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => [grain, bump, floor].join(); return m;
}
const made = {};
export function look(name) {
  if (made[name]) return made[name]; const d = L[name]; if (!d) throw Error('no look ' + name); const { grain, bump, glow, lamp, sheen, ...o } = d[3];
  const m = new THREE.MeshPhysicalMaterial({ color: d[0], metalness: d[1], roughness: d[2], ...o }); if (sheen) { m.sheen = sheen; m.sheenRoughness = .5; m.sheenColor.set('#8a7a78'); } if (glow) { m.emissive.set(glow); m.emissiveIntensity = 0; } m.userData.lamp = lamp; patch(m, { grain, bump }); m.name = name; return made[name] = m;
}
