const cv = document.getElementById('c');
const MOBILE = matchMedia('(pointer:coarse)').matches;
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1 : 1.25)); R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; // 軽くするため：解像度の上限を下げ、影のぼかしを簡易に
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
const S = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
const TX = {}; ['floor', 'wallpaper', 'wainscot', 'plaster', 'wood', 'cloth', 'burlap', 'metal'].forEach(n => TX[n] = 'tex/' + n + '.jpg');
