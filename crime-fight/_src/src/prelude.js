const cv = document.getElementById('c');
const MOBILE = matchMedia('(pointer:coarse)').matches;
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.25 : 1.5)); R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
const S = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
const TX = {}; ['floor', 'wallpaper', 'wainscot', 'plaster', 'wood', 'cloth', 'burlap', 'metal'].forEach(n => TX[n] = 'tex/' + n + '.jpg');
