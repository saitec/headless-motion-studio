// Where the camera is. Kept apart so parts can plan a way in that avoids it.
import { V, spline } from './surf.js';
const { PI, sin, cos } = Math;
// time, angle round the car (0 = nose, 90 = right side, 180 = tail), height angle, distance, look-at x, y
const K = [[0, 124, 27, 15.5, -.9, .3], [1.6, 134, 32, 14, -.3, .3], [3.2, 160, 44, 12.6, 0, .25], [5.0, 180, 56, 10.6, .0, .2], [6.6, 198, 50, 11.4, .1, .3], [7.6, 254, 45, 15, .1, .3], [8.7, 322, 43, 13, .2, .35], [10.2, 356, 45, 11.0, .1, .4], [12.2, 392, 46, 12.4, 0, .5], [14.0, 424, 36, 15.6, 0, .55], [16.0, 470, 28, 17.4, 0, .6], [17.8, 530, 24, 14.8, 0, .6], [19.4, 628, 15, 18.6, 0, .6], [21.0, 672, 10, 18.6, 0, .62], [22.6, 686, 9.5, 18.6, .1, .62], [25, 694, 9.5, 19, .1, .62]];
const [Az, El, Di, Lx, Ly] = [1, 2, 3, 4, 5].map((i) => spline(K.map((k) => [k[0], k[i]])));
export const eye = (t) => { const a = Az(t) * PI / 180, e = El(t) * PI / 180, f = V(Lx(t), Ly(t), 0); return { pos: V(cos(e) * cos(a), sin(e), cos(e) * sin(a)).multiplyScalar(Di(t)).add(f), focus: f, fov: 27 }; };
