"""Convierte el volcado del humano de MPFB (CC0) en public/exercises/human.bin + human.json.
Uso: python build_mesh.py raw.npz carpeta_de_salida
Todo queda en metros, Y arriba, mirando a +Z, izquierda de la persona = +X."""
import numpy as np, json, sys, os
src, out = sys.argv[1], sys.argv[2]
d = np.load(src)
co = d['co'].astype(float); W = d['W'].astype(float); names = list(d['names']); faces = d['faces']
H = dict(zip(d['bn'], d['head'])); TL = dict(zip(d['bn'], d['tail']))
S = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((np.asarray(x, float)-a)/(b-a), 0, 1))
grp = lambda g: W[:, names.index(g)] > .5

# ---------- esqueleto simplificado ----------
bones, parent, pos = [], [], []
def bone(n, p, at): bones.append(n); parent.append(bones.index(p) if p else -1); pos.append(np.array(at, float))
bone('pelvis', None, [0, .006, .93]); bone('spine1', 'pelvis', H['spine05'] + [0, .015, .03])
bone('spine2', 'spine1', H['spine03']); bone('spine3', 'spine2', H['spine02']); bone('chest', 'spine3', H['spine01'])
bone('neck', 'chest', H['neck01']); bone('head', 'neck', H['neck03'])
for s in 'LR':
    g = lambda n: H[n+'.'+s]
    bone('clav'+s, 'chest', g('clavicle')); bone('delt'+s, 'clav'+s, g('upperarm01'))
    bone('arm1'+s, 'clav'+s, g('upperarm01')); bone('arm2'+s, 'arm1'+s, g('upperarm02'))
    bone('fore1'+s, 'arm2'+s, g('lowerarm01')); bone('fore2'+s, 'fore1'+s, g('lowerarm02')); bone('hand'+s, 'fore2'+s, g('wrist'))
    for f in range(1, 6):
        for j in range(1, 4): bone(f'f{f}{j}{s}', 'hand'+s if j == 1 else f'f{f}{j-1}{s}', g(f'finger{f}-{j}'))
    bone('thigh1'+s, 'pelvis', g('upperleg01')); bone('thigh2'+s, 'thigh1'+s, g('upperleg02'))
    bone('shin1'+s, 'thigh2'+s, g('lowerleg01')); bone('shin2'+s, 'shin1'+s, g('lowerleg02'))
    bone('foot'+s, 'shin2'+s, g('foot')); bone('toe'+s, 'foot'+s, g('toe3-1'))
def target(n):
    b, s = (n[:-2], n[-1]) if n[-2:] in ('.L', '.R') else (n, '')
    if b == 'root' or b == 'pelvis': return 'pelvis'
    if b.startswith('spine'): return {'05': 'spine1', '04': 'spine1', '03': 'spine2', '02': 'spine3', '01': 'chest'}[b[5:]]
    if b == 'breast': return 'spine3'
    if b.startswith('neck'): return 'neck' if b != 'neck03' else 'head'
    m = {'clavicle': 'clav', 'shoulder01': 'delt', 'upperarm01': 'arm1', 'upperarm02': 'arm2', 'lowerarm01': 'fore1', 'lowerarm02': 'fore2', 'wrist': 'hand',
         'upperleg01': 'thigh1', 'upperleg02': 'thigh2', 'lowerleg01': 'shin1', 'lowerleg02': 'shin2', 'foot': 'foot'}
    if b in m: return m[b]+s
    if b.startswith('metacarpal'): return 'hand'+s
    if b.startswith('finger'): return 'f'+b[6]+b[8]+s
    if b.startswith('toe'): return 'toe'+s
    return 'head'
SW = np.zeros((len(co), len(bones)))
for i, n in enumerate(names):
    if n in H: SW[:, bones.index(target(n))] += W[:, i]

# ---------- normales y vecinos ----------
tri = np.array([t for f in faces for t in ([f[:3], [f[0], f[2], f[3]]] if f[3] >= 0 else [f[:3]])])
def normals(P, T):
    n = np.zeros_like(P); fn = np.cross(P[T[:, 1]]-P[T[:, 0]], P[T[:, 2]]-P[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], fn)
    return n/np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
N = normals(co, tri)
def smooth(v, T, it):
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    v = v.copy(); deg = np.bincount(e[:, 0], minlength=len(v)).astype(float); deg[deg == 0] = 1
    for _ in range(it):
        a = np.zeros_like(v); np.add.at(a, e[:, 0], v[e[:, 1]]); a /= deg.reshape(-1, *[1]*(v.ndim-1)); v = .5*v+.5*a
    return v

# ---------- mapa de músculos (posición de reposo) ----------
MUS = ['chest', 'upperChest', 'frontDelt', 'sideDelt', 'rearDelt', 'traps', 'lats', 'midBack', 'lowerBack', 'abs', 'obliques', 'biceps', 'triceps',
       'forearmFlex', 'forearmExt', 'glutes', 'abductors', 'quads', 'hams', 'adductors', 'calves']
M = np.zeros((len(co), len(MUS)))
x, y, z = co.T; ax = np.abs(x); nx, ny, nz = N.T; onx = nx*np.sign(x)
def put(n, w): M[:, MUS.index(n)] = np.maximum(M[:, MUS.index(n)], w)
part = lambda *b: sum(SW[:, bones.index(q)] for q in b)
armW = sum(part('arm1'+s, 'arm2'+s, 'delt'+s) for s in 'LR'); foreW = sum(part('fore1'+s, 'fore2'+s) for s in 'LR')
legW = sum(part('thigh1'+s, 'thigh2'+s) for s in 'LR'); shinW = sum(part('shin1'+s, 'shin2'+s) for s in 'LR')
handW = sum(part('hand'+s, *[f'f{f}{j}{s}' for f in range(1, 6) for j in (1, 2, 3)]) for s in 'LR')
tor = 1-np.clip(foreW+legW+shinW+handW, 0, 1); tor[z > 1.52] = 0
band = lambda v, a, b, c, e: S(a, b, v)*(1-S(c, e, v))
front, back = S(-.05, .25, -ny), S(-.05, .25, ny)
put('chest', tor*front*band(z, 1.185, 1.215, 1.355, 1.40)*S(.006, .016, ax)*(1-S(.150, .185, ax)))
put('upperChest', tor*front*band(z, 1.30, 1.335, 1.385, 1.415)*S(.006, .016, ax)*(1-S(.150, .185, ax)))
put('abs', tor*front*band(z, .92, .96, 1.165, 1.195)*S(.003, .009, ax)*(1-S(.060, .082, ax)))
put('obliques', tor*band(z, .95, .985, 1.13, 1.18)*S(.075, .10, ax)*S(-.55, -.2, -ny))
put('lowerBack', tor*back*band(z, .955, .985, 1.10, 1.15)*S(.004, .012, ax)*(1-S(.055, .085, ax)))
latin = .035+.10*S(1.05, 1.22, z)
put('lats', tor*S(-.35, .05, ny)*band(z, 1.04, 1.09, 1.27, 1.315)*S(latin-.03, latin+.005, ax)*(1-S(.19, .22, ax)))
put('midBack', tor*back*band(z, 1.17, 1.21, 1.36, 1.40)*S(.004, .012, ax)*(1-S(.085, .12, ax)))
put('traps', tor*S(-.1, .3, ny+.8*nz)*band(z, 1.30, 1.36, 1.485, 1.515)*S(.002, .010, ax)*(1-S(.11+.0*z, .16, ax))*S(-.075, -.045, y))
for s, sg in (('L', 1), ('R', -1)):
    sh, el, wr = pos[bones.index('arm1'+s)], pos[bones.index('fore1'+s)], pos[bones.index('hand'+s)]
    side = sg*x > 0
    u = (el-sh)/np.linalg.norm(el-sh); L = np.linalg.norm(el-sh); f = (wr-el); fl = np.linalg.norm(f); f = f/fl
    bi = f-u*(f@u); bi /= np.linalg.norm(bi); lat = np.cross(u, bi)*(-sg)
    if lat[2]*1 < 0: lat = -lat
    r = co-sh; t = r@u/L; rr = r-np.outer(r@u, u); rn = N-np.outer(N@u, u); rn /= np.maximum(np.linalg.norm(rn, axis=1), 1e-9)[:, None]
    cb, cl = rn@bi, rn@lat; aw = np.clip(armW*1.4, 0, 1)*side
    put('biceps', aw*S(.05, .45, cb)*band(t, .30, .46, .86, .98))
    put('triceps', aw*S(.0, .40, -cb)*band(t, .22, .42, .84, .97))
    dz = side*S(.10, .45, np.clip(armW+part('clav'+s)*.0, 0, 1))
    # deltoides: tres porciones según hacia dónde mira la normal en el plano horizontal
    fy = N@np.array([0, -1, 0.]); dtop = dz*(1-S(.44, .62, t))*S(-.35, -.05, r@np.array([sg*.6, 0, .8])/.12+.25)
    put('frontDelt', dtop*S(.15, .5, fy)); put('rearDelt', dtop*S(.15, .5, -fy)); put('sideDelt', dtop*(1-S(.40, .68, np.abs(fy)))*S(-.1, .3, N@np.array([sg*.7, 0, .7])))
    # antebrazo: flexores del lado de la palma, extensores del dorso
    k = pos[bones.index('f31'+s)]; i2, i5 = pos[bones.index('f21'+s)], pos[bones.index('f51'+s)]
    palm = np.cross(k-wr, i5-i2)*(-sg); palm /= np.linalg.norm(palm)
    if palm[0]*sg > 0: palm = -palm
    t2 = (co-el)@f/fl; pn = N@palm; fw = np.clip(foreW*1.3, 0, 1)*side
    put('forearmFlex', fw*S(-.1, .3, pn)*band(t2, .06, .18, .68, .9)); put('forearmExt', fw*S(-.1, .3, -pn)*band(t2, .06, .18, .68, .9))
    # piernas
    hp, kn, an = pos[bones.index('thigh1'+s)], pos[bones.index('shin1'+s)], pos[bones.index('foot'+s)]
    tz = (hp[2]-z)/(hp[2]-kn[2]); lw = np.clip((legW+part('pelvis'))*1.4, 0, 1)*side*(1-armW)*(1-handW)*(1-foreW)
    put('quads', lw*S(-.05, .35, -ny+.35*onx)*band(tz, .10, .25, .90, 1.0)*(1-S(.75, .95, -onx)))
    put('hams', lw*S(.05, .4, ny)*band(tz, .24, .36, .88, 1.0))
    put('adductors', lw*S(.35, .7, -onx)*band(tz, .12, .2, .62, .8))
    put('glutes', lw*S(.0, .35, ny)*band(tz, -.24, -.12, .16, .26)*S(.004, .014, ax))
    put('abductors', lw*S(.35, .7, onx)*band(tz, -.24, -.12, .08, .2))
    ts = (kn[2]-z)/(kn[2]-an[2]); put('calves', np.clip(shinW*1.3, 0, 1)*side*S(-.05, .3, ny+.25*np.abs(nx))*band(ts, .05, .14, .52, .68))
M = np.clip(smooth(M, tri, 3), 0, 1)

# ---------- color, pelo, short ----------
def hexc(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], float)
SKIN, HAIR, SHORT, WHITE, SOLE = map(hexc, ('#d8c6b8', '#2a3042', '#26365c', '#f4f5f7', '#c9d0da'))
C = np.tile(SKIN, (len(co), 1)); body = grp('body')
zl = np.interp(y, [-.16, -.13, -.09, -.065, -.055, -.03, 0, .06], [1.695, 1.683, 1.668, 1.655, 1.60, 1.60, 1.555, 1.54])
hair = body*(part('head') > .5)*S(-.004, .006, z-zl)*(ax < .2)
ear = (ax > .073)*(z < 1.655)*(z > 1.55)*(y > -.075)*(y < .0); hair = hair*(1-ear)
co2 = co+N*(hair*.011)[:, None]; C = C*(1-hair[:, None])+HAIR*hair[:, None]
brow = body*np.exp(-((z-1.640-.004*S(.02, .04, ax))/.0035)**2)*band(ax, .010, .016, .044, .052)*(y < -.115); C = C*(1-.75*brow[:, None])+HAIR*.75*brow[:, None]
lips = body*np.exp(-((z-1.549)/.006)**2)*(1-S(.014, .024, ax))*(y < -.13); C = C*(1-.35*lips[:, None])+hexc('#b5746a')*.35*lips[:, None]
for g, sg in (('helper-l-eye', 1), ('helper-r-eye', -1)):
    m = grp(g); c = (co[m].min(0)+co[m].max(0))/2; q = (co-c); q /= np.linalg.norm(q, axis=1)[:, None]; C[m] = WHITE
    C[m & (-q[:, 1] > .86)] = HAIR
sock = body*band(z, .05, .06, .118, .121)*(ax < .3); C = C*(1-sock[:, None])+WHITE*sock[:, None]
arms = armW+foreW+handW > .4
V = [(co2[:, i]) for i in range(3)]
keep_eye = grp('helper-l-eye') | grp('helper-r-eye')
tight = grp('helper-tights') & ~arms & (ax < .33)
under = body & (z > .67) & (z < .98) & (ax < .33) & ~arms
foot = body & (z < .055) & (ax < .33)
F_body = tri[(body | keep_eye)[tri].all(1) & ~under[tri].all(1) & ~foot[tri].all(1)]
F_sh = tri[(tight & (z > .60) & (z < .985))[tri].all(1)]
sh = np.unique(F_sh); hemk = 1-S(.60, .75, z)
e = np.sort(np.concatenate([F_sh[:, [0, 1]], F_sh[:, [1, 2]], F_sh[:, [2, 0]]]), 1); ue, ct = np.unique(e, axis=0, return_counts=True)
rim = np.zeros(len(co), bool); rim[ue[ct == 1].reshape(-1)] = True
Ns = normals(co, F_sh); co2[sh] = co[sh]+Ns[sh]*(.008+.010*hemk[sh])[:, None]; C[sh] = SHORT
top_ = np.where(rim & (z > .85))[0]; near = np.where(body & (np.abs(z-.992) < .022) & (ax < .3) & ~arms)[0]
ang = np.arctan2(x[near], -y[near]); rad = np.hypot(x[near], y[near])
for i in top_:
    da = np.abs((ang-np.arctan2(x[i], -y[i])+np.pi) % (2*np.pi)-np.pi); w_ = np.exp(-(da/.12)**2); r_ = (w_@rad)/w_.sum()+.007
    a_ = np.arctan2(x[i], -y[i]); co2[i, 0], co2[i, 1] = r_*np.sin(a_), -r_*np.cos(a_)
# el short hereda el peso (y el músculo) de la piel que tiene debajo, así acompaña sin romperse
cand = np.where(body & (z > .5) & (z < 1.05) & (ax < .33) & ~arms)[0]
for i in sh:
    cs = cand[(x[cand]*x[i] >= 0) | (ax[i] < .004)]
    dd = ((co[cs]-co[i])**2).sum(1); k = np.argsort(dd)[:6]; ww = 1/(dd[k]+1e-6); ww /= ww.sum(); SW[i] = ww@SW[cs[k]]; M[i] = ww@M[cs[k]]
SW[:] = np.where(np.isin(np.arange(len(co)), sh)[:, None], smooth(SW, F_sh, 6), SW)
co2[rim & (z > .85), 2] = .992; co2[rim & (z < .85), 2] = .612
C[sh[(z[sh] > .955)]] = hexc('#3d5288')
P = [co2]; CC = [C]; SWs = [SW]; MM = [M]; FF = [F_body, F_sh]
# ---------- zapatillas: secciones a lo largo del pie ----------
# la cintura acompaña a la pelvis (no al muslo) y el short no se dobla con la rodilla
for s in 'LR':
    t1, t2, k1, k2 = (bones.index(b+s) for b in ('thigh1', 'thigh2', 'shin1', 'shin2'))
    k = S(.85, .985, z)*(~arms); mv = SW[:, t1]*k; SW[:, t1] -= mv; SW[:, 0] += mv
    on = np.isin(np.arange(len(co)), sh); SW[on, t2] += SW[on, k1]+SW[on, k2]; SW[on, k1] = 0; SW[on, k2] = 0
base = len(co)
for s, sg in (('L', 1), ('R', -1)):
    st = np.linspace(0, 1, 23); Y = .058-.300*st
    hw = np.interp(st, [0, .04, .12, .3, .5, .7, .85, .95, 1], [.010, .024, .033, .036, .041, .049, .046, .033, .012])
    ht = np.interp(st, [0, .04, .12, .32, .42, .55, .7, .85, .95, 1], [.055, .082, .094, .092, .082, .064, .053, .045, .036, .022])
    cx = np.interp(st, [0, .3, .7, 1], [.194, .197, .206, .203]); nr = 20; ring = []
    for i in range(len(st)):
        for k in range(nr):
            a = 2*np.pi*k/nr; c, q = np.cos(a), np.sin(a); e = .62
            X = cx[i]+hw[i]*np.sign(c)*abs(c)**e*(1.0 if q < 0 else 1-.28*q**2*(1 if st[i] > .4 else .35)); zz = -.014+(ht[i]+.014)*(.5+.5*np.sign(q)*abs(q)**e)
            if st[i] > .8: zz += .012*((st[i]-.8)/.2)**2*(1 if q < 0 else 0)
            ring.append([sg*X, Y[i], zz])
    ring = np.array(ring); n = len(ring); f = []
    for i in range(len(st)-1):
        for k in range(nr):
            a, b = i*nr+k, i*nr+(k+1) % nr; f += [[a, b, b+nr], [a, b+nr, a+nr]]
    for k in range(1, nr-1): f += [[0, k+1, k], [n-nr, n-nr+k, n-nr+k+1]]
    f = np.array(f)
    nn = normals(ring, f)
    if (nn*(ring-ring.mean(0))).sum() < 0: f = f[:, ::-1]
    P.append(ring); FF.append(f+base); base += n
    c = np.tile(hexc('#eef1f6'), (n, 1)); c[ring[:, 2] < .012] = SOLE; CC.append(c)
    w = np.zeros((n, len(bones))); tw = S(-.135, -.175, ring[:, 1]); w[:, bones.index('toe'+s)] = tw; w[:, bones.index('foot'+s)] = 1-tw; SWs.append(w); MM.append(np.zeros((n, len(MUS))))
P, C, SW, M = map(np.concatenate, (P, CC, SWs, MM)); F = np.concatenate(FF)
use = np.unique(F); re = -np.ones(len(P), int); re[use] = np.arange(len(use)); F = re[F]; P, C, SW, M = P[use], C[use], SW[use], M[use]
toY = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
P = toY(P); top = np.argsort(-SW, 1)[:, :4]; wt = np.take_along_axis(SW, top, 1); wt /= wt.sum(1, keepdims=True); wt = np.round(wt*255).astype(int); wt[:, 0] += 255-wt.sum(1)
parts = [('position', np.round(P*16000).astype('<i2')), ('index', F.astype('<u2').reshape(-1)), ('skinIndex', top.astype('u1')), ('skinWeight', wt.astype('u1')),
         ('color', np.clip(np.round(C), 0, 255).astype('u1')), ('muscle', np.round(M*255).astype('u1'))]
off = 0; meta = {}; blob = b''
for n, a in parts:
    b = a.tobytes(); b += b'\0'*(-len(b) % 4); meta[n] = [off, a.size]; blob += b; off += len(b)
os.makedirs(out, exist_ok=True); open(out+'/human.bin', 'wb').write(blob)
json.dump({'vertices': len(P), 'scale': 1/16000, 'buffers': meta, 'muscles': MUS, 'bones': [{'name': b, 'parent': p, 'pos': [round(float(v), 4) for v in toY(q)]} for b, p, q in zip(bones, parent, pos)]}, open(out+'/human.json', 'w'), separators=(',', ':'))
print(len(P), len(F), len(blob), len(bones), P.min(0), P.max(0), 'sin peso:', (SW.sum(1) < .5).sum())
