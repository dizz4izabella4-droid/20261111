// A single progress indicator covers model loading, cloth calculation and final fitting.
window.createTailorLoading=function(){
 const panel=document.getElementById('progress'),viewport=document.getElementById('viewport'),bar=panel.querySelector('[role="progressbar"]'),fill=panel.querySelector('i'),percent=panel.querySelector('output'),detail=panel.querySelector('.progress-detail');
 let busy=true;
 return {
  get busy(){return busy;},
  setStreaming(value){panel.classList.toggle("streaming",value);},
  show(value,message){
   const progress=Math.max(0,Math.min(100,Math.round(value)));busy=true;panel.hidden=false;viewport.setAttribute('aria-busy','true');bar.setAttribute('aria-valuenow',String(progress));bar.setAttribute('aria-valuetext',progress+'% '+message);fill.style.width=progress+'%';percent.textContent=progress+'%';detail.textContent=message;
  },
  hide(){busy=false;panel.classList.remove("streaming");panel.hidden=true;viewport.setAttribute('aria-busy','false');},
  // Yield through a paint before a synchronous geometry operation starts.
  paint(){return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));}
 };
};

// Built by _src/build.mjs. Three.js geometry helpers: MIT; see THREE-LICENSE.txt.
window.installShitateyaAccessories=function(api){
const {BufferGeometry,BufferAttribute,Vector3,Mesh,MeshStandardMaterial}=api;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class Vector2{constructor(x=0,y=0){this.x=x;this.y=y;}}
class Float32BufferAttribute extends BufferAttribute{constructor(a,n){super(new Float32Array(a),n);}}
class Shape{constructor(){this.points=[];}moveTo(x,y){this.points.push([x,y]);}lineTo(x,y){this.points.push([x,y]);}}
class ExtrudeGeometry extends BufferGeometry{constructor(shape=new Shape(),{depth=0}={}){super();const p=shape.points,N=p.length,pos=[],idx=[];for(const z of [0,depth])for(const [x,y] of p)pos.push(x,y,z);for(let j=0;j<N;j++){const k=(j+1)%N;idx.push(j,k,j+N,k,k+N,j+N);}for(let j=1;j<N-1;j++)idx.push(0,j+1,j,N,N+j,N+j+1);this.setAttribute('position',new Float32BufferAttribute(pos,3));this.setIndex(idx);this.computeVertexNormals();}}


class LatheGeometry extends BufferGeometry {

	
	constructor( points = [ new Vector2( 0, - 0.5 ), new Vector2( 0.5, 0 ), new Vector2( 0, 0.5 ) ], segments = 12, phiStart = 0, phiLength = Math.PI * 2 ) {

		super();

		this.type = 'LatheGeometry';

		
		this.parameters = {
			points: points,
			segments: segments,
			phiStart: phiStart,
			phiLength: phiLength
		};

		segments = Math.floor( segments );

		// clamp phiLength so it's in range of [ 0, 2PI ]

		phiLength = clamp( phiLength, 0, Math.PI * 2 );

		// buffers

		const indices = [];
		const vertices = [];
		const uvs = [];
		const initNormals = [];
		const normals = [];

		// helper variables

		const inverseSegments = 1.0 / segments;
		const vertex = new Vector3();
		const uv = new Vector2();
		const normal = new Vector3();
		const curNormal = new Vector3();
		const prevNormal = new Vector3();
		let dx = 0;
		let dy = 0;

		// pre-compute normals for initial "meridian"

		for ( let j = 0; j <= ( points.length - 1 ); j ++ ) {

			switch ( j ) {

				case 0:				// special handling for 1st vertex on path

					dx = points[ j + 1 ].x - points[ j ].x;
					dy = points[ j + 1 ].y - points[ j ].y;

					normal.x = dy * 1.0;
					normal.y = - dx;
					normal.z = dy * 0.0;

					prevNormal.copy( normal );

					normal.normalize();

					initNormals.push( normal.x, normal.y, normal.z );

					break;

				case ( points.length - 1 ):	// special handling for last Vertex on path

					prevNormal.normalize();

					initNormals.push( prevNormal.x, prevNormal.y, prevNormal.z );

					break;

				default:			// default handling for all vertices in between

					dx = points[ j + 1 ].x - points[ j ].x;
					dy = points[ j + 1 ].y - points[ j ].y;

					normal.x = dy * 1.0;
					normal.y = - dx;
					normal.z = dy * 0.0;

					curNormal.copy( normal );

					normal.x += prevNormal.x;
					normal.y += prevNormal.y;
					normal.z += prevNormal.z;

					normal.normalize();

					initNormals.push( normal.x, normal.y, normal.z );

					prevNormal.copy( curNormal );

			}

		}

		// generate vertices, uvs and normals

		for ( let i = 0; i <= segments; i ++ ) {

			const phi = phiStart + i * inverseSegments * phiLength;

			const sin = Math.sin( phi );
			const cos = Math.cos( phi );

			for ( let j = 0; j <= ( points.length - 1 ); j ++ ) {

				// vertex

				vertex.x = points[ j ].x * sin;
				vertex.y = points[ j ].y;
				vertex.z = points[ j ].x * cos;

				vertices.push( vertex.x, vertex.y, vertex.z );

				// uv

				uv.x = i / segments;
				uv.y = j / ( points.length - 1 );

				uvs.push( uv.x, uv.y );

				// normal

				const x = initNormals[ 3 * j + 0 ] * sin;
				const y = initNormals[ 3 * j + 1 ];
				const z = initNormals[ 3 * j + 0 ] * cos;

				normals.push( x, y, z );

			}

		}

		// indices

		for ( let i = 0; i < segments; i ++ ) {

			for ( let j = 0; j < ( points.length - 1 ); j ++ ) {

				const base = j + i * points.length;

				const a = base;
				const b = base + points.length;
				const c = base + points.length + 1;
				const d = base + 1;

				// faces

				indices.push( a, b, d );
				indices.push( c, d, b );

			}

		}

		// build geometry

		this.setIndex( indices );
		this.setAttribute( 'position', new Float32BufferAttribute( vertices, 3 ) );
		this.setAttribute( 'uv', new Float32BufferAttribute( uvs, 2 ) );
		this.setAttribute( 'normal', new Float32BufferAttribute( normals, 3 ) );

	}

	copy( source ) {

		super.copy( source );

		this.parameters = Object.assign( {}, source.parameters );

		return this;

	}

	
	static fromJSON( data ) {

		return new LatheGeometry( data.points, data.segments, data.phiStart, data.phiLength );

	}

}




class CylinderGeometry extends BufferGeometry {

	
	constructor( radiusTop = 1, radiusBottom = 1, height = 1, radialSegments = 32, heightSegments = 1, openEnded = false, thetaStart = 0, thetaLength = Math.PI * 2 ) {

		super();

		this.type = 'CylinderGeometry';

		
		this.parameters = {
			radiusTop: radiusTop,
			radiusBottom: radiusBottom,
			height: height,
			radialSegments: radialSegments,
			heightSegments: heightSegments,
			openEnded: openEnded,
			thetaStart: thetaStart,
			thetaLength: thetaLength
		};

		const scope = this;

		radialSegments = Math.floor( radialSegments );
		heightSegments = Math.floor( heightSegments );

		// buffers

		const indices = [];
		const vertices = [];
		const normals = [];
		const uvs = [];

		// helper variables

		let index = 0;
		const indexArray = [];
		const halfHeight = height / 2;
		let groupStart = 0;

		// generate geometry

		generateTorso();

		if ( openEnded === false ) {

			if ( radiusTop > 0 ) generateCap( true );
			if ( radiusBottom > 0 ) generateCap( false );

		}

		// build geometry

		this.setIndex( indices );
		this.setAttribute( 'position', new Float32BufferAttribute( vertices, 3 ) );
		this.setAttribute( 'normal', new Float32BufferAttribute( normals, 3 ) );
		this.setAttribute( 'uv', new Float32BufferAttribute( uvs, 2 ) );

		function generateTorso() {

			const normal = new Vector3();
			const vertex = new Vector3();

			let groupCount = 0;

			// this will be used to calculate the normal
			const slope = ( radiusBottom - radiusTop ) / height;

			// generate vertices, normals and uvs

			for ( let y = 0; y <= heightSegments; y ++ ) {

				const indexRow = [];

				const v = y / heightSegments;

				// calculate the radius of the current row

				const radius = v * ( radiusBottom - radiusTop ) + radiusTop;

				for ( let x = 0; x <= radialSegments; x ++ ) {

					const u = x / radialSegments;

					const theta = u * thetaLength + thetaStart;

					const sinTheta = Math.sin( theta );
					const cosTheta = Math.cos( theta );

					// vertex

					vertex.x = radius * sinTheta;
					vertex.y = - v * height + halfHeight;
					vertex.z = radius * cosTheta;
					vertices.push( vertex.x, vertex.y, vertex.z );

					// normal

					normal.set( sinTheta, slope, cosTheta ).normalize();
					normals.push( normal.x, normal.y, normal.z );

					// uv

					uvs.push( u, 1 - v );

					// save index of vertex in respective row

					indexRow.push( index ++ );

				}

				// now save vertices of the row in our index array

				indexArray.push( indexRow );

			}

			// generate indices

			for ( let x = 0; x < radialSegments; x ++ ) {

				for ( let y = 0; y < heightSegments; y ++ ) {

					// we use the index array to access the correct indices

					const a = indexArray[ y ][ x ];
					const b = indexArray[ y + 1 ][ x ];
					const c = indexArray[ y + 1 ][ x + 1 ];
					const d = indexArray[ y ][ x + 1 ];

					// faces

					if ( radiusTop > 0 || y !== 0 ) {

						indices.push( a, b, d );
						groupCount += 3;

					}

					if ( radiusBottom > 0 || y !== heightSegments - 1 ) {

						indices.push( b, c, d );
						groupCount += 3;

					}

				}

			}

			// add a group to the geometry. this will ensure multi material support

			scope.addGroup( groupStart, groupCount, 0 );

			// calculate new start value for groups

			groupStart += groupCount;

		}

		function generateCap( top ) {

			// save the index of the first center vertex
			const centerIndexStart = index;

			const uv = new Vector2();
			const vertex = new Vector3();

			let groupCount = 0;

			const radius = ( top === true ) ? radiusTop : radiusBottom;
			const sign = ( top === true ) ? 1 : - 1;

			// first we generate the center vertex data of the cap.
			// because the geometry needs one set of uvs per face,
			// we must generate a center vertex per face/segment

			for ( let x = 1; x <= radialSegments; x ++ ) {

				// vertex

				vertices.push( 0, halfHeight * sign, 0 );

				// normal

				normals.push( 0, sign, 0 );

				// uv

				uvs.push( 0.5, 0.5 );

				// increase index

				index ++;

			}

			// save the index of the last center vertex
			const centerIndexEnd = index;

			// now we generate the surrounding vertices, normals and uvs

			for ( let x = 0; x <= radialSegments; x ++ ) {

				const u = x / radialSegments;
				const theta = u * thetaLength + thetaStart;

				const cosTheta = Math.cos( theta );
				const sinTheta = Math.sin( theta );

				// vertex

				vertex.x = radius * sinTheta;
				vertex.y = halfHeight * sign;
				vertex.z = radius * cosTheta;
				vertices.push( vertex.x, vertex.y, vertex.z );

				// normal

				normals.push( 0, sign, 0 );

				// uv

				uv.x = ( cosTheta * 0.5 ) + 0.5;
				uv.y = ( sinTheta * 0.5 * sign ) + 0.5;
				uvs.push( uv.x, uv.y );

				// increase index

				index ++;

			}

			// generate indices

			for ( let x = 0; x < radialSegments; x ++ ) {

				const c = centerIndexStart + x;
				const i = centerIndexEnd + x;

				if ( top === true ) {

					// face top

					indices.push( i, i + 1, c );

				} else {

					// face bottom

					indices.push( i + 1, i, c );

				}

				groupCount += 3;

			}

			// add a group to the geometry. this will ensure multi material support

			scope.addGroup( groupStart, groupCount, top === true ? 1 : 2 );

			// calculate new start value for groups

			groupStart += groupCount;

		}

	}

	copy( source ) {

		super.copy( source );

		this.parameters = Object.assign( {}, source.parameters );

		return this;

	}

	
	static fromJSON( data ) {

		return new CylinderGeometry( data.radiusTop, data.radiusBottom, data.height, data.radialSegments, data.heightSegments, data.openEnded, data.thetaStart, data.thetaLength );

	}

}




class ConeGeometry extends CylinderGeometry {

	
	constructor( radius = 1, height = 1, radialSegments = 32, heightSegments = 1, openEnded = false, thetaStart = 0, thetaLength = Math.PI * 2 ) {

		super( 0, radius, height, radialSegments, heightSegments, openEnded, thetaStart, thetaLength );

		this.type = 'ConeGeometry';

		
		this.parameters = {
			radius: radius,
			height: height,
			radialSegments: radialSegments,
			heightSegments: heightSegments,
			openEnded: openEnded,
			thetaStart: thetaStart,
			thetaLength: thetaLength
		};

	}

	
	static fromJSON( data ) {

		return new ConeGeometry( data.radius, data.height, data.radialSegments, data.heightSegments, data.openEnded, data.thetaStart, data.thetaLength );

	}

}



class SphereGeometry extends BufferGeometry {

	
	constructor( radius = 1, widthSegments = 32, heightSegments = 16, phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI ) {

		super();

		this.type = 'SphereGeometry';

		
		this.parameters = {
			radius: radius,
			widthSegments: widthSegments,
			heightSegments: heightSegments,
			phiStart: phiStart,
			phiLength: phiLength,
			thetaStart: thetaStart,
			thetaLength: thetaLength
		};

		widthSegments = Math.max( 3, Math.floor( widthSegments ) );
		heightSegments = Math.max( 2, Math.floor( heightSegments ) );

		const thetaEnd = Math.min( thetaStart + thetaLength, Math.PI );

		let index = 0;
		const grid = [];

		const vertex = new Vector3();
		const normal = new Vector3();

		// buffers

		const indices = [];
		const vertices = [];
		const normals = [];
		const uvs = [];

		// generate vertices, normals and uvs

		for ( let iy = 0; iy <= heightSegments; iy ++ ) {

			const verticesRow = [];

			const v = iy / heightSegments;
			const theta = thetaStart + v * thetaLength;

			const y = radius * Math.cos( theta );
			const ringRadius = Math.sqrt( radius * radius - y * y );

			// special case for the poles

			let uOffset = 0;

			if ( iy === 0 && thetaStart === 0 ) {

				uOffset = 0.5 / widthSegments;

			} else if ( iy === heightSegments && thetaEnd === Math.PI ) {

				uOffset = - 0.5 / widthSegments;

			}

			for ( let ix = 0; ix <= widthSegments; ix ++ ) {

				const u = ix / widthSegments;
				const phi = phiStart + u * phiLength;

				// vertex

				vertex.x = - ringRadius * Math.cos( phi );
				vertex.y = y;
				vertex.z = ringRadius * Math.sin( phi );

				vertices.push( vertex.x, vertex.y, vertex.z );

				// normal

				normal.copy( vertex ).normalize();
				normals.push( normal.x, normal.y, normal.z );

				// uv

				uvs.push( u + uOffset, 1 - v );

				verticesRow.push( index ++ );

			}

			grid.push( verticesRow );

		}

		// indices

		for ( let iy = 0; iy < heightSegments; iy ++ ) {

			for ( let ix = 0; ix < widthSegments; ix ++ ) {

				const a = grid[ iy ][ ix + 1 ];
				const b = grid[ iy ][ ix ];
				const c = grid[ iy + 1 ][ ix ];
				const d = grid[ iy + 1 ][ ix + 1 ];

				if ( iy !== 0 || thetaStart > 0 ) indices.push( a, b, d );
				if ( iy !== heightSegments - 1 || thetaEnd < Math.PI ) indices.push( b, c, d );

			}

		}

		// build geometry

		this.setIndex( indices );
		this.setAttribute( 'position', new Float32BufferAttribute( vertices, 3 ) );
		this.setAttribute( 'normal', new Float32BufferAttribute( normals, 3 ) );
		this.setAttribute( 'uv', new Float32BufferAttribute( uvs, 2 ) );

	}

	copy( source ) {

		super.copy( source );

		this.parameters = Object.assign( {}, source.parameters );

		return this;

	}

	
	static fromJSON( data ) {

		return new SphereGeometry( data.radius, data.widthSegments, data.heightSegments, data.phiStart, data.phiLength, data.thetaStart, data.thetaLength );

	}

}



class BoxGeometry extends BufferGeometry {

	
	constructor( width = 1, height = 1, depth = 1, widthSegments = 1, heightSegments = 1, depthSegments = 1 ) {

		super();

		this.type = 'BoxGeometry';

		
		this.parameters = {
			width: width,
			height: height,
			depth: depth,
			widthSegments: widthSegments,
			heightSegments: heightSegments,
			depthSegments: depthSegments
		};

		const scope = this;

		// segments

		widthSegments = Math.floor( widthSegments );
		heightSegments = Math.floor( heightSegments );
		depthSegments = Math.floor( depthSegments );

		// buffers

		const indices = [];
		const vertices = [];
		const normals = [];
		const uvs = [];

		// helper variables

		let numberOfVertices = 0;
		let groupStart = 0;

		// build each side of the box geometry

		buildPlane( 'z', 'y', 'x', - 1, - 1, depth, height, width, depthSegments, heightSegments, 0 ); // px
		buildPlane( 'z', 'y', 'x', 1, - 1, depth, height, - width, depthSegments, heightSegments, 1 ); // nx
		buildPlane( 'x', 'z', 'y', 1, 1, width, depth, height, widthSegments, depthSegments, 2 ); // py
		buildPlane( 'x', 'z', 'y', 1, - 1, width, depth, - height, widthSegments, depthSegments, 3 ); // ny
		buildPlane( 'x', 'y', 'z', 1, - 1, width, height, depth, widthSegments, heightSegments, 4 ); // pz
		buildPlane( 'x', 'y', 'z', - 1, - 1, width, height, - depth, widthSegments, heightSegments, 5 ); // nz

		// build geometry

		this.setIndex( indices );
		this.setAttribute( 'position', new Float32BufferAttribute( vertices, 3 ) );
		this.setAttribute( 'normal', new Float32BufferAttribute( normals, 3 ) );
		this.setAttribute( 'uv', new Float32BufferAttribute( uvs, 2 ) );

		function buildPlane( u, v, w, udir, vdir, width, height, depth, gridX, gridY, materialIndex ) {

			const segmentWidth = width / gridX;
			const segmentHeight = height / gridY;

			const widthHalf = width / 2;
			const heightHalf = height / 2;
			const depthHalf = depth / 2;

			const gridX1 = gridX + 1;
			const gridY1 = gridY + 1;

			let vertexCounter = 0;
			let groupCount = 0;

			const vector = new Vector3();

			// generate vertices, normals and uvs

			for ( let iy = 0; iy < gridY1; iy ++ ) {

				const y = iy * segmentHeight - heightHalf;

				for ( let ix = 0; ix < gridX1; ix ++ ) {

					const x = ix * segmentWidth - widthHalf;

					// set values to correct vector component

					vector[ u ] = x * udir;
					vector[ v ] = y * vdir;
					vector[ w ] = depthHalf;

					// now apply vector to vertex buffer

					vertices.push( vector.x, vector.y, vector.z );

					// set values to correct vector component

					vector[ u ] = 0;
					vector[ v ] = 0;
					vector[ w ] = depth > 0 ? 1 : - 1;

					// now apply vector to normal buffer

					normals.push( vector.x, vector.y, vector.z );

					// uvs

					uvs.push( ix / gridX );
					uvs.push( 1 - ( iy / gridY ) );

					// counters

					vertexCounter += 1;

				}

			}

			// indices

			// 1. you need three indices to draw a single face
			// 2. a single segment consists of two faces
			// 3. so we need to generate six (2*3) indices per segment

			for ( let iy = 0; iy < gridY; iy ++ ) {

				for ( let ix = 0; ix < gridX; ix ++ ) {

					const a = numberOfVertices + ix + gridX1 * iy;
					const b = numberOfVertices + ix + gridX1 * ( iy + 1 );
					const c = numberOfVertices + ( ix + 1 ) + gridX1 * ( iy + 1 );
					const d = numberOfVertices + ( ix + 1 ) + gridX1 * iy;

					// faces

					indices.push( a, b, d );
					indices.push( b, c, d );

					// increase counter

					groupCount += 6;

				}

			}

			// add a group to the geometry. this will ensure multi material support

			scope.addGroup( groupStart, groupCount, materialIndex );

			// calculate new start value for groups

			groupStart += groupCount;

			// update total number of vertices

			numberOfVertices += vertexCounter;

		}

	}

	copy( source ) {

		super.copy( source );

		this.parameters = Object.assign( {}, source.parameters );

		return this;

	}

	
	static fromJSON( data ) {

		return new BoxGeometry( data.width, data.height, data.depth, data.widthSegments, data.heightSegments, data.depthSegments );

	}

}


const THREE={BufferGeometry,Float32BufferAttribute,Vector2,Vector3,Mesh,MeshStandardMaterial,LatheGeometry,CylinderGeometry,ConeGeometry,SphereGeometry,BoxGeometry,Shape,ExtrudeGeometry};
// Geometry and presets reused from 帽子屋と靴屋 (Created by dizz).
// CPU geometry only: the existing tailor renderer and GLB writer remain authoritative.

const DEF={height:1.7,crownR:0.45,tipR:0.02,taper:1.6,bend:0.35,brimR:1.25,curl:0.12,wave:0.05,waves:3,th:0.03,bandPos:0.08,bandH:0.12,buckle:0.12,bulge:0,spikes:0,spikeH:0.2,feather:0,col:'#4a2f86',band:'#c23b5a'};
const S={
 sl1:[['height','高さ',0.4,3,0.01],['crownR','頭まわり',0.3,0.8,0.01],['tipR','先端の太さ',0,0.25,0.01],['taper','絞りカーブ',0,3,0.05],['bulge','膨らみ',0,1,0.01],['bend','先端の曲がり',-1,1,0.01],['th','生地の厚み',0.01,0.1,0.005]],
 sl2:[['brimR','つばの広さ',0.6,2,0.01],['curl','つばの反り',-0.5,0.5,0.01],['wave','波打ちの大きさ',0,0.3,0.005],['waves','波の数',2,8,1]],
 sl3:[['bandPos','帯の位置',0.02,0.4,0.01],['bandH','帯の幅',0.04,0.3,0.01],['buckle','バックル',0,0.3,0.01],['feather','羽根',0,1,0.01],['spikes','王冠のとがり数',0,12,1],['spikeH','とがりの高さ',0.05,0.5,0.01]]};

const PRE={
 '魔法使い':{...DEF},
 '魔女風':{...DEF,height:2.1,bend:0.7,brimR:1.5,curl:-0.15,wave:0.1,waves:4},
 '見習い':{...DEF,height:1.0,brimR:0.95,bend:0.2,taper:1.2,wave:0.03,buckle:0.08},
 'ベレー帽':{...DEF,height:0.4,crownR:0.42,tipR:0.2,taper:0.9,bulge:0.9,bend:0.1,brimR:0.45,curl:0,wave:0,th:0.02,bandPos:0.02,bandH:0.05,buckle:0,col:'#a52a3a',band:'#a52a3a'},
 '冒険者帽':{...DEF,height:0.8,tipR:0.3,taper:1.2,bend:-0.2,brimR:0.95,curl:-0.3,wave:0.04,waves:2,feather:0.8,buckle:0.08,col:'#2f6b3a',band:'#6b4a2a'}
};
const SD={length:1.0,width:0.42,footH:0.42,toePoint:0.3,curl:0,shaftH:0.7,shaftR:0.21,flare:0.25,sole:0.06,heel:0.1,laces:6,cuff:0.06,buckle:0.07,pair:0,col:'#5a3a22',soleCol:'#2a1c12'};

const SS1=[['length','靴の長さ',0.6,1.6,0.01],['width','幅',0.25,0.7,0.01],['footH','甲の高さ',0.2,0.7,0.01],['toePoint','つま先の尖り',0,1,0.01],['curl','つま先の反り',0,0.8,0.01]];
const SS2=[['shaftH','筒の高さ',0,1.5,0.01],['shaftR','筒の太さ',0.1,0.3,0.01],['flare','口の広がり',0,1,0.01],['sole','靴底の厚み',0.02,0.15,0.005],['heel','ヒールの高さ',0,0.3,0.005]];
const SS3=[['laces','靴ひもの本数',0,10,1],['cuff','折り返し',0,0.2,0.005],['buckle','バックルとベルト',0,0.15,0.005],['pair','左右ペア表示(0/1)',0,1,1]];
const SPRE={
 'ブーツ':{...SD},
 '短靴':{...SD,shaftH:0,footH:0.34,heel:0.04,cuff:0,buckle:0,toePoint:0.1,col:'#7a4a2a'},
 '魔法使いの靴':{...SD,shaftH:0.25,flare:0.6,toePoint:0.9,curl:0.6,heel:0.04,laces:0,cuff:0,buckle:0.08,col:'#4a2f86',soleCol:'#c9a5ff'},
 'ロングブーツ':{...SD,shaftH:1.3,shaftR:0.24,flare:0.5,heel:0.18,laces:0,cuff:0.1,buckle:0.08,col:'#2a2a33',soleCol:'#111111'}
};

const presets={hat:PRE,shoes:SPRE};
const sliders={hat:Object.values(S).flat(),shoes:[...SS1,...SS2,...SS3.filter(x=>x[0]!=='pair')]};
// Include preset values beyond the old slider limits (e.g. beret brim and adventurer tip).
for(const kind of ['hat','shoes'])for(const slider of sliders[kind]){
 const values=Object.values(presets[kind]).map(p=>p[slider[0]]).filter(Number.isFinite);
 slider[2]=Math.min(slider[2],...values);slider[3]=Math.max(slider[3],...values);
}
const fitSliders={hat:[['scale','大きさ',.5,2,.01],['up','上下',-.5,.5,.01],['forward','前後',-.5,.5,.01]],shoes:[['scale','大きさ',.7,1.5,.01]]};
function normalize(input){
 const out={};
 for(const kind of ['hat','shoes']){
  const x=input?.[kind]; if(!x || typeof x!=='object'){out[kind]=null;continue;}
  const base=kind==='hat'?DEF:SD, p={...base};
  for(const [key,,min,max] of sliders[kind])if(Number.isFinite(x.parameters?.[key]))p[key]=Math.max(min,Math.min(max,x.parameters[key]));
  for(const key of kind==='hat'?['col','band']:['col','soleCol'])if(/^#[0-9a-f]{6}$/i.test(x.parameters?.[key]))p[key]=x.parameters[key];
  const fit={scale:1,up:0,forward:0};
  for(const [key,,min,max] of fitSliders[kind])if(Number.isFinite(x.fit?.[key]))fit[key]=Math.max(min,Math.min(max,x.fit[key]));
  out[kind]={parameters:p,fit};
 }
 return out;
}
function fromPack(pack){
 if(pack?.format!=='boushiya-attach-v1'||!pack.parameters)throw Error('帽子屋と靴屋の attach.json を選んでください。');
 const p=pack.parameters, fit=p.fit||{};
 return normalize({hat:p.hat?{parameters:p.hat,fit:{scale:fit.hatScale,up:fit.hatUp,forward:fit.hatFwd}}:null,shoes:p.shoe?{parameters:p.shoe,fit:{scale:fit.shoeScale}}:null});
}
function hatMeshes(P){
 const meshes=[];
 const matHat=new THREE.MeshStandardMaterial({color:P.col}),matBand=new THREE.MeshStandardMaterial({color:P.band}),matGold=new THREE.MeshStandardMaterial({color:'#e6c15a'}),matFeather=new THREE.MeshStandardMaterial({color:'#f2efe6'});
 const H=P.height,th=P.th,cR=P.crownR,tR=Math.min(P.tipR,cR),bR=Math.max(P.brimR,cR+0.03);
 const rAt=t=>tR+(cR-tR)*Math.pow(1-t,P.taper)+P.bulge*cR*Math.sin(Math.PI*t);
 const bendX=y=>{const u=Math.min(Math.max(y/H,0),1);return P.bend*H*0.5*u*u;};
 const brimY=s=>-P.curl*(bR-cR)*s*s;
 const N=40,M=14,pts=[];
 pts.push(new THREE.Vector2(0,H));
 for(let i=0;i<=N;i++){const t=1-i/N;pts.push(new THREE.Vector2(rAt(t),t*H));}
 for(let j=1;j<=M;j++){const s=j/M;pts.push(new THREE.Vector2(cR+(bR-cR)*s,brimY(s)));}
 pts.push(new THREE.Vector2(bR,brimY(1)-th));
 for(let j=M-1;j>=0;j--){const s=j/M;pts.push(new THREE.Vector2(cR+(bR-cR)*s,brimY(s)-th));}
 for(let i=0;i<=N;i++){const t=i/N;pts.push(new THREE.Vector2(Math.max(rAt(t)-th,0),t*H-th));}
 pts.push(new THREE.Vector2(0,H-th));
 const g=new THREE.LatheGeometry(pts,72);
 const pos=g.attributes.position;
 for(let i=0;i<pos.count;i++){
  let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  const r=Math.hypot(x,z),j=i%pts.length;
  if(j>=N+2&&j<=N+2+2*M){
   const s=Math.min((r-cR)/(bR-cR),1);
   y+=P.wave*Math.sin(P.waves*Math.atan2(z,x))*s*s;
  }else{x+=bendX(y);}
  pos.setXYZ(i,x,y,z);
 }
 g.computeVertexNormals();
 const hat=new THREE.Mesh(g,matHat);meshes.push(hat);

 const t0=P.bandPos,t1=Math.min(P.bandPos+P.bandH,0.98),off=th+0.012,bp=[];
 for(let k=0;k<=8;k++){const t=t0+(t1-t0)*k/8;bp.push(new THREE.Vector2(rAt(t)+off,t*H));}
 const bg=new THREE.LatheGeometry(bp,72);const bpos=bg.attributes.position;
 for(let i=0;i<bpos.count;i++)bpos.setX(i,bpos.getX(i)+bendX(bpos.getY(i)));
 bg.computeVertexNormals();meshes.push(new THREE.Mesh(bg,matBand));

 if(P.buckle>0.01){
  const tm=(t0+t1)/2,bk=new THREE.Mesh(new THREE.BoxGeometry(P.buckle,P.buckle*1.1,0.03),matGold);
  bk.position.set(bendX(tm*H),tm*H,rAt(tm)+off+0.012);meshes.push(bk);
 }
 if(P.spikes>0){
  const sh=P.spikeH,rr=rAt(1)-th/2;
  for(let k=0;k<P.spikes;k++){const a=k/P.spikes*Math.PI*2,c=new THREE.Mesh(new THREE.ConeGeometry(0.05,sh,8),matGold);
   c.position.set(bendX(H)+Math.cos(a)*rr,H+sh/2,Math.sin(a)*rr);meshes.push(c);}
 }
 if(P.feather>0.01){
  const tm=(t0+t1)/2,f=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),matFeather);
  f.scale.set(0.03,P.feather*0.5,0.12);f.rotation.z=-0.45;
  f.position.set(bendX(tm*H)+rAt(tm)+off+0.03+P.feather*0.1,tm*H+P.feather*0.4,0);meshes.push(f);
 }

 return meshes;
}
function shoeMeshesFor(P2){
 const shoeMeshes=[];
 const matUpper=new THREE.MeshStandardMaterial({color:P2.col}),matSole=new THREE.MeshStandardMaterial({color:P2.soleCol}),matGold=new THREE.MeshStandardMaterial({color:'#e6c15a'}),matLace=new THREE.MeshStandardMaterial({color:'#f2efe6'}),matDark=new THREE.MeshStandardMaterial({color:'#120c08'});
 const Lg=P2.length,hw0=P2.width/2,st=P2.sole,Z=28,R=24;
 const fac=t=>{let f=1;
  if(t<0.2){const a=1-t/0.2;f=Math.sqrt(Math.max(0,1-a*a));}
  if(t>0.72){const s=(t-0.72)/0.28;f*=Math.pow(Math.max(0,1-s*s),0.5+P2.toePoint*0.5);}
  return f;};
 const cu=t=>P2.curl*Lg*Math.pow(Math.max(0,(t-0.88)/0.12),2);
 const Hf=t=>P2.footH*(0.5+0.5*Math.pow(1-t,0.9));
 const lift=t=>P2.heel*Math.pow(Math.max(0,1-t/0.6),1.3);
 const pos=[],idx=[];
 for(let i=0;i<=Z;i++){const t=i/Z,f=fac(t),hw=hw0*f,hh=Hf(t)*Math.pow(f,0.3),z=-Lg/2+t*Lg,c=cu(t);
  for(let j=0;j<R;j++){const p=j/R*Math.PI*2;pos.push(hw*Math.cos(p),Math.pow(Math.max(0,Math.sin(p)),0.7)*hh+c+lift(t),z);}}
 for(let i=0;i<Z;i++)for(let j=0;j<R;j++){const a=i*R+j,b=i*R+(j+1)%R,c2=(i+1)*R+j,d=(i+1)*R+(j+1)%R;idx.push(a,c2,b,b,c2,d);}
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
 shoeMeshes.push(new THREE.Mesh(g,matUpper));
 // 靴底
 const sh=new THREE.Shape(),L=[];
 for(let i=0;i<=Z;i++){const t=i/Z;L.push([hw0*fac(t)+0.02,-(-Lg/2+t*Lg)]);}
 L.forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));
 for(let i=Z;i>=0;i--)sh.lineTo(-L[i][0],L[i][1]);
 const sg=new THREE.ExtrudeGeometry(sh,{depth:st,bevelEnabled:false});
 sg.rotateX(-Math.PI/2);sg.translate(0,-st,0);
 const sp=sg.attributes.position;
 for(let i=0;i<sp.count;i++){const t=(sp.getZ(i)+Lg/2)/Lg;const tt=Math.min(Math.max(t,0),1);sp.setY(i,sp.getY(i)+cu(tt)+lift(tt));}
 sg.computeVertexNormals();
 shoeMeshes.push(new THREE.Mesh(sg,matSole));
 // ヒール
 if(P2.heel>0.005){
  const hh2=Math.max(lift(0.12),0.01);const hg=new THREE.CylinderGeometry(P2.width*0.26,P2.width*0.3,hh2,16);
  hg.translate(0,-st+hh2/2,-Lg/2+Lg*0.12);shoeMeshes.push(new THREE.Mesh(hg,matSole));
 }
 // 筒
 const ay=P2.footH*0.75,shH=P2.shaftH;
 if(shH>0.01){
  const sr=Math.min(P2.shaftR,hw0*1.1);
  const cg=new THREE.CylinderGeometry(sr*(1+P2.flare),sr,shH,28,1,true);
  const zc=-Lg/2+Lg*0.27,yb=ay+lift(0.27),rt=sr*(1+P2.flare);
  cg.translate(0,yb+shH/2,zc);shoeMeshes.push(new THREE.Mesh(cg,matUpper));
  if(P2.cuff>0.005){const ug=new THREE.CylinderGeometry(rt+0.03,rt+0.03,P2.cuff,28,1,true);ug.translate(0,yb+shH-P2.cuff/2,zc);shoeMeshes.push(new THREE.Mesh(ug,matSole));}
  if(P2.buckle>0.01&&shH>0.12){const rm=sr*(1+P2.flare*0.45)+0.03,ym=yb+shH*0.45;
   const bg=new THREE.CylinderGeometry(rm,rm,0.06,28,1,true);bg.translate(0,ym,zc);shoeMeshes.push(new THREE.Mesh(bg,matSole));
   const bk=new THREE.Mesh(new THREE.BoxGeometry(P2.buckle,P2.buckle,0.02),matGold);bk.position.set(0,ym,zc+rm+0.01);shoeMeshes.push(bk);}
 }
 const topY=t=>Hf(t)*Math.pow(fac(t),0.3)+cu(t)+lift(t);
 if(P2.laces>0){const n=Math.round(P2.laces);for(let k=0;k<n;k++){const t=0.48+0.18*(n>1?k/(n-1):0.5),hwL=hw0*fac(t);
  const lg=new THREE.CylinderGeometry(0.012,0.012,hwL*0.8,8);lg.rotateZ(Math.PI/2);lg.translate(0,topY(t)+0.008,-Lg/2+t*Lg);shoeMeshes.push(new THREE.Mesh(lg,matLace));}}
 if(shH<=0.01){const og=new THREE.SphereGeometry(1,20,8);og.scale(hw0*0.55,0.012,Lg*0.1);og.translate(0,topY(0.27)+0.003,-Lg/2+Lg*0.27);shoeMeshes.push(new THREE.Mesh(og,matDark));}

 return shoeMeshes;
}
function generate(body,design){
 const state=normalize(design.accessories),parts=[],boxes=[];
 const convert=(meshes,name,bone,scale,origin)=>{
  const joint=body.names.indexOf(bone);if(joint<0)throw Error('取り付ける骨がありません：'+bone);
  const prims=meshes.map(mesh=>{
   mesh.updateMatrix();const g=mesh.geometry.clone().applyMatrix4(mesh.matrix);
   g.scale(...(Array.isArray(scale)?scale:[scale,scale,scale]));g.translate(...origin);g.computeVertexNormals();
   const position=g.attributes.position.array.slice(),normal=g.attributes.normal.array.slice(),count=position.length/3;
   const joints=new Uint16Array(count*4),weights=new Float32Array(count*4),color=new Float32Array(count*3);
   for(let v=0;v<count;v++){joints[v*4]=joint;weights[v*4]=1;color.set(mesh.material.color.toArray(),v*3);}
   const index=g.index?new Uint16Array(g.index.array):Uint16Array.from({length:count},(_,v)=>v);
   g.dispose();return {position,normal,joints,weights,color,index,maxDist:new Float32Array(count),soft:null,mat:mesh.material.color.getHexString()==='e6c15a'?'trim_gold':'cloth_double'};
  });
  parts.push({name,kind:bone==='head'?'hat':'shoes',prims});
 };
 if(state.hat&&design.hat.on&&!(design.cape.on&&design.hood.on&&design.hood.pose==='up')){
  const {parameters:p,fit}=state.hat,head=body.headFit||{height:Math.max(.12,body.H-body.J.head[1]),top:body.H,centerX:body.J.head[0],centerZ:body.J.head[2],radiusX:.07,radiusZ:.085};
  const opening=Math.max(.1,p.crownR-p.th),sx=head.radiusX*1.08/opening*fit.scale,sz=head.radiusZ*1.08/opening*fit.scale,sy=Math.sqrt(sx*sz);
  const meshes=hatMeshes(p);convert(meshes,'cloth_boushi_hat','head',[sx,sy,sz],[head.centerX,head.top-head.height*.1+fit.up*head.height,head.centerZ+fit.forward*head.height]);
  dispose(meshes);
 }
 if(state.shoes&&design.shoes.on){
  const {parameters:p,fit}=state.shoes, meshes=shoeMeshesFor(p),footLen=.128*body.H,scale=footLen*1.2/p.length*fit.scale;
  let floor=Infinity;for(let v=1;v<body.P.length;v+=3)floor=Math.min(floor,body.P[v]);
  const lift=p.heel*Math.pow(Math.max(0,1-.27/.6),1.3),shaft=p.shaftH>.01;
  for(const side of ['l','r']){
   const foot=body.J['foot_'+side],z=foot[2]+.25*footLen;
   convert(meshes,'cloth_boushi_shoe_'+side,'foot_'+side,scale,[foot[0],floor,z]);
   boxes.push({x:foot[0],halfWidth:Math.max(p.width/2,shaft?Math.min(p.shaftR,p.width/2*1.1)*(1+p.flare):0)*scale*1.1,zmin:z-p.length*scale/2-.004,zmax:z+p.length*scale/2+.004,ymax:floor+(shaft?p.footH*.75+lift+p.shaftH:p.footH*.85)*scale});
  }
  dispose(meshes);
 }
 return {parts,boxes};
}
function dispose(meshes){for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}}
function hideFeet(position,index,boxes){
 const out=index.slice();
 const inside=(v,b)=>Math.abs(position[v*3]-b.x)<b.halfWidth&&position[v*3+1]<b.ymax&&position[v*3+2]>b.zmin&&position[v*3+2]<b.zmax;
 for(let k=0;k<out.length;k+=3)if(boxes.some(b=>[out[k],out[k+1],out[k+2]].every(v=>inside(v,b))))out[k+1]=out[k+2]=out[k];
 return out;
}

// Measure every visible body/head part in the primary body's coordinate frame.
// The original GLB is retained for rendering/export; measurement does not move the user's parts.
function analyzeBody(bytes,api){
 const g=api.parseGLB(bytes),js=g.js,nodes=js.nodes||[],parents=new Map(),world=new Map();
 const {Matrix4,Quaternion,Vector3}=api;
 nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parents.set(c,i)));
 function matrix(i){
  if(world.has(i))return world.get(i);
  const n=nodes[i],local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3(...n.translation||[0,0,0]),new Quaternion(...n.rotation||[0,0,0,1]),new Vector3(...n.scale||[1,1,1]));
  const m=parents.has(i)?matrix(parents.get(i)).clone().multiply(local):local;world.set(i,m);return m;
 }
 const required=['hips','spine','chest','neck','head','upperarm_l','forearm_l','hand_l','upperarm_r','forearm_r','hand_r','thigh_l','shin_l','foot_l','thigh_r','shin_r','foot_r'];
 const active=new Set();function visit(i){if(nodes[i]?.extras?.partsStudio?.visible===false)return;active.add(i);for(const c of nodes[i]?.children||[])visit(c);}
 for(const i of js.scenes?.[js.scene||0]?.nodes||[])visit(i);
 const valid=nodes.map((n,i)=>({n,i,skin:js.skins?.[n.skin]})).filter(({n,i,skin})=>active.has(i)&&n.mesh!==undefined&&!String(n.name||'').startsWith('cloth_')&&skin&&required.every(name=>skin.joints.some(j=>nodes[j].name===name)));
 valid.sort((a,b)=>js.meshes[b.n.mesh].primitives.reduce((s,p)=>s+js.accessors[p.attributes.POSITION].count,0)-js.meshes[a.n.mesh].primitives.reduce((s,p)=>s+js.accessors[p.attributes.POSITION].count,0));
 const main=valid[0];if(!main)throw Error('スペアボディの骨格を持つ素体が見つかりません。');
 const inverse=matrix(main.i).clone().invert(),names=main.skin.joints.map(i=>nodes[i].name),J={};
 for(const i of main.skin.joints)J[nodes[i].name]=new Vector3().setFromMatrixPosition(inverse.clone().multiply(matrix(i))).toArray();
 function role(i){let n=nodes[i],type=n.extras?.partType||n.extras?.partsStudio?.type;if(type)return type;
  if(/^hair|髪/i.test(n.name||''))return 'hair';
  if(/^face|^head$|顔/i.test(n.name||'')&&n.mesh!==undefined)return 'face';
  return parents.has(i)?role(parents.get(i)):null;
 }
 const P=[],JN=[],W=[],dom=[],tris=[],soft=[[],[],[]],headPoints=[],fallbackHead=[],torsoTriangles=[];
 const scaleWeights=(a,index)=>js.accessors[index]?.normalized&&!(a instanceof Float32Array)?(a instanceof Uint8Array?1/255:1/65535):1;
 for(const i of active){
  const n=nodes[i];if(n.mesh===undefined||String(n.name||'').startsWith('cloth_')||role(i)==='garment')continue;
  const mesh=js.meshes[n.mesh],skin=js.skins?.[n.skin],type=role(i),isBody=i===main.i||(skin&&type!=='face'&&type!=='hair'&&required.every(name=>skin.joints.some(j=>nodes[j].name===name)));
  const isHead=type==='face'&&!/ear|eye|lash|brow|teeth|tongue|hair|髪|耳/i.test(n.name||'');
  if(!isBody&&!isHead)continue;
  const transform=inverse.clone().multiply(matrix(i)),v=new Vector3();
  for(const prim of mesh.primitives){
   const a=prim.attributes;if(a.POSITION===undefined||prim.mode!==undefined&&prim.mode!==4)continue;
   const raw=api.readAccessor(g,a.POSITION),pos=raw.slice(),count=pos.length/3;
   const morph=n.weights||mesh.weights||[];
   for(let t=0;t<(prim.targets?.length||0);t++)if(morph[t]&&prim.targets[t].POSITION!==undefined){const delta=api.readAccessor(g,prim.targets[t].POSITION);for(let k=0;k<pos.length;k++)pos[k]+=morph[t]*delta[k];}
   for(let k=0;k<count;k++){v.fromArray(pos,k*3).applyMatrix4(transform);pos.set(v.toArray(),k*3);}
   const index=prim.indices===undefined?Uint32Array.from({length:count},(_,k)=>k):api.readAccessor(g,prim.indices),used=new Set(index);
   if(isHead){for(const k of used)headPoints.push(Array.from(pos.subarray(k*3,k*3+3)));}
   if(!isBody)continue;
   const j=a.JOINTS_0===undefined?null:api.readAccessor(g,a.JOINTS_0),w=a.WEIGHTS_0===undefined?null:api.readAccessor(g,a.WEIGHTS_0),factor=w?scaleWeights(w,a.WEIGHTS_0):1;
   const attrs=['_SOFTNESS','_MAX_OFFSET','_DAMPING'].map(key=>a[key]===undefined?null:api.readAccessor(g,a[key]));
   const base=P.length/3;
   for(let k=0;k<count;k++){
    P.push(pos[k*3],pos[k*3+1],pos[k*3+2]);let strongest=-1,dominant='chest';
    for(let b=0;b<4;b++){const weight=w?w[k*4+b]*factor:b===0?1:0,name=j?nodes[skin.joints[j[k*4+b]]]?.name:'chest',joint=names.indexOf(name);JN.push(joint<0?names.indexOf('chest'):joint);W.push(weight);if(weight>strongest){strongest=weight;dominant=name;}}
    dom.push(dominant);for(let b=0;b<3;b++)soft[b].push(attrs[b]?.[k]||0);
    if(used.has(k)&&dominant==='head')fallbackHead.push([pos[k*3],pos[k*3+1],pos[k*3+2]]);
   }
   for(let k=0;k<index.length;k+=3){const ids=[index[k],index[k+1],index[k+2]];if(ids[0]===ids[1]||ids[1]===ids[2]||ids[0]===ids[2])continue;
    const tri=ids.map(v=>Array.from(pos.subarray(v*3,v*3+3)));tris.push(tri);
    if(ids.every(v=>/^(chest|spine|neck|hips|upperarm)/.test(dom[base+v]))&&ids.some(v=>/^(chest|spine|neck|hips)/.test(dom[base+v])))torsoTriangles.push({points:tri,offset:Math.max(...ids.map(v=>soft[1][base+v]))});
   }
  }
 }
 let skull=headPoints.length?headPoints:fallbackHead;
 let estimatedHead=false;
 const estimatedSkull=()=>{const h=Math.max(.16,Math.abs(J.head[1]-J.neck[1])*2.6),points=[];for(const x of [-.065,.065])for(const y of [0,h])for(const z of [-.085,.085])points.push([J.head[0]+x,J.head[1]+y,J.head[2]+z]);return points;};
 if(!skull.length){estimatedHead=true;skull=estimatedSkull();}
 const bounds=points=>{const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const p of points)for(let a=0;a<3;a++){min[a]=Math.min(min[a],p[a]);max[a]=Math.max(max[a],p[a]);}return {min,max};};
 const rawSkull=bounds(skull);
 if(!headPoints.length&&(rawSkull.max[1]<J.head[1]+.04||rawSkull.max[1]-rawSkull.min[1]<.10)){
  estimatedHead=true;skull=estimatedSkull();
 }
 const skullBox=bounds(skull),height=Math.max(.08,skullBox.max[1]-skullBox.min[1]),upper=skull.filter(p=>p[1]>skullBox.min[1]+height*.55),cap=bounds(upper.length?upper:skull);
 const headFit={centerX:(cap.min[0]+cap.max[0])/2,centerZ:(cap.min[2]+cap.max[2])/2,top:skullBox.max[1],bottom:skullBox.min[1],height,radiusX:Math.max(.025,(cap.max[0]-cap.min[0])/2),radiusZ:Math.max(.025,(cap.max[2]-cap.min[2])/2),estimated:estimatedHead,source:headPoints.length?'assembled-head':estimatedHead?'estimated-head':'body-head'};
 // Slice the real neck surface; open necks cannot be measured reliably from an SDF sign.
 let neckFit=null;
 for(const offset of [.01,0,-.01]){const y=J.neck[1]+offset,points=[];for(const tri of tris)for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3];if(y<Math.min(a[1],b[1])||y>Math.max(a[1],b[1])||Math.abs(b[1]-a[1])<1e-9)continue;const t=(y-a[1])/(b[1]-a[1]),x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t;if(Math.abs(x-J.neck[0])<.13&&Math.abs(z-J.neck[2])<.15)points.push([x,y,z]);}
  if(points.length>5){neckFit={radiusX:Math.max(.015,...points.map(p=>Math.abs(p[0]-J.neck[0]))),radiusZ:Math.max(.015,...points.map(p=>Math.abs(p[2]-J.neck[2])))};break;}
 }
 const all=bounds(tris.flat());return {g,nodeIndex:main.i,skinIndex:main.n.skin,bodyMatrix:matrix(main.i).toArray(),names,J,P,JN,W,dom,tris,torsoTriangles,headFit,neckFit,soft,count:P.length/3,H:Math.max(headFit.top,all.max[1]),xmax:Math.max(Math.abs(all.min[0]),Math.abs(all.max[0])),zmin:all.min[2],zmax:all.max[2]};
}

// Exact front surface queries in XY, indexed spatially; no breast-size search limit.
function createChestEnvelope(body){
 const cell=Math.max(.008,body.H*.01),bins=new Map(),ybins=new Map(),triangles=body.torsoTriangles||[],minY=Math.min(body.J.spine[1]-.025,body.J.hips?.[1]??Infinity),maxY=body.J.neck[1]+.015;
 for(const tri of triangles){const p=tri.points;if(Math.max(...p.map(v=>v[1]))<minY||Math.min(...p.map(v=>v[1]))>maxY)continue;
  for(let y=Math.floor(Math.min(...p.map(v=>v[1]))/cell);y<=Math.floor(Math.max(...p.map(v=>v[1]))/cell);y++){if(!ybins.has(y))ybins.set(y,[]);ybins.get(y).push(tri);}
  const den=(p[1][1]-p[2][1])*(p[0][0]-p[2][0])+(p[2][0]-p[1][0])*(p[0][1]-p[2][1]);if(Math.abs(den)<1e-12)continue;
  const t={...tri,den};
  for(let y=Math.floor(Math.min(...p.map(v=>v[1]))/cell);y<=Math.floor(Math.max(...p.map(v=>v[1]))/cell);y++)for(let x=Math.floor(Math.min(...p.map(v=>v[0]))/cell);x<=Math.floor(Math.max(...p.map(v=>v[0]))/cell);x++){
   const key=x+','+y;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(t);
  }
 }
 const front=(x,y)=>{
  if(y<minY||y>maxY)return -Infinity;let front=-Infinity;
  for(const t of bins.get(Math.floor(x/cell)+','+Math.floor(y/cell))||[]){const [a,b,c]=t.points,u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/t.den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/t.den,w=1-u-v;
   if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6)front=Math.max(front,u*a[2]+v*b[2]+w*c[2]+(t.offset||0));
  }
  return front;
 };
 front.centerX=body.J.spine[0];front.centerZ=body.J.spine[2];
 front.radial=(x,y,z)=>{
  if(y<minY||y>maxY)return -Infinity;
  const vx=x-front.centerX,vz=z-front.centerZ,len=Math.hypot(vx,vz);if(len<1e-9)return -Infinity;const dx=vx/len,dz=vz/len;let radius=-Infinity;
  for(const t of ybins.get(Math.floor(y/cell))||[]){
   const points=[];
   for(let k=0;k<3;k++){const a=t.points[k],b=t.points[(k+1)%3];if(y<Math.min(a[1],b[1])-1e-8||y>Math.max(a[1],b[1])+1e-8)continue;
    if(Math.abs(b[1]-a[1])<1e-10){points.push([a[0],a[2]],[b[0],b[2]]);continue;}
    const f=(y-a[1])/(b[1]-a[1]),p=[a[0]+(b[0]-a[0])*f,a[2]+(b[2]-a[2])*f];if(!points.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<1e-8))points.push(p);
   }
   if(points.length<2)continue;const [a,b]=points,ex=b[0]-a[0],ez=b[1]-a[1],den=dx*ez-dz*ex;if(Math.abs(den)<1e-12)continue;
   const ax=a[0]-front.centerX,az=a[1]-front.centerZ,r=(ax*ez-az*ex)/den,u=(ax*dz-az*dx)/den;
   if(r>0&&u>=-1e-6&&u<=1+1e-6)radius=Math.max(radius,r+(t.offset||0));
  }
  return radius;
 };
 return front;
}

// Refine and fit actual rendered/exported triangles, after cloth interpolation.
function fitChestPrimitive(input,body,front,clearance,api,simple=false){
 if(simple){const position=input.position.slice(),margin=clearance+.006*body.H/1.533,min=Math.min(body.J.spine[1]-.015,(body.J.hips?.[1]??Infinity)+.015),max=body.J.neck[1]+.012;for(let i=0;i<position.length;i+=3){const x=position[i]-front.centerX,z=position[i+2]-front.centerZ,r=Math.hypot(x,z),y=position[i+1];if(!r||y<min||y>max)continue;const target=front.radial(position[i],y,position[i+2])+margin;if(Number.isFinite(target)&&r<target){position[i]=front.centerX+x*target/r;position[i+2]=front.centerZ+z*target/r;}}const g=new api.BufferGeometry();g.setAttribute('position',new api.BufferAttribute(position,3));g.setIndex(new api.BufferAttribute(input.index,1));g.computeVertexNormals();const normal=g.attributes.normal.array.slice();g.dispose();return {prim:{...input,position,normal},parents:[],originalCount:position.length/3};
 }
 const uv=input.uv?Array.from(input.uv):null;
 const originalCount=input.position.length/3,position=Array.from(input.position),color=Array.from(input.color),normal=Array.from(input.normal),joints=Array.from(input.joints),weights=Array.from(input.weights),maxDist=Array.from(input.maxDist),soft=input.soft?.map(a=>Array.from(a)),parents=[];
 let index=Array.from(input.index);
 const unit=body.H/1.533,margin=clearance+.003*unit,minY=Math.min(body.J.spine[1]-.015*unit,(body.J.hips?.[1]??Infinity)+.015*unit),maxY=body.J.neck[1]+.012*unit;
 const eligible=v=>position[v*3+1]>minY&&position[v*3+1]<maxY;
 const append=ids=>{
  const v=position.length/3;parents.push(ids);
  for(const [arr,size] of [[position,3],[normal,3],[color,3],[maxDist,1],...(uv?[[uv,2]]:[]),...(soft||[]).map(a=>[a,1])])for(let k=0;k<size;k++)arr.push(ids.reduce((s,i)=>s+arr[i*size+k],0)/ids.length);
  const influences=new Map();for(const i of ids)for(let k=0;k<4;k++){const joint=joints[i*4+k];influences.set(joint,(influences.get(joint)||0)+weights[i*4+k]/ids.length);}
  const best=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4),total=best.reduce((s,p)=>s+p[1],0)||1;
  for(let k=0;k<4;k++){joints.push(best[k]?.[0]||0);weights.push((best[k]?.[1]||0)/total);}return v;
 };
 for(let pass=0;pass<3;pass++){
  const split=new Map(),key=(a,b)=>a<b?a+','+b:b+','+a;
  for(let t=0;t<index.length;t+=3){const ids=index.slice(t,t+3);if(!ids.some(eligible))continue;
   for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],dx=position[a*3]-position[b*3],dy=position[a*3+1]-position[b*3+1];
    if(dx*dx+dy*dy>(.014*unit)**2)split.set(key(a,b),[a,b]);}
  }
  if(!split.size||position.length/3+split.size+index.length/3>60000)break;
  for(const [k,ids] of split)split.set(k,append(ids));
  const refined=[];
  for(let t=0;t<index.length;t+=3){const ids=index.slice(t,t+3),boundary=[];let changed=false;
   for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3];boundary.push(a);const mid=split.get(key(a,b));if(mid!==undefined){boundary.push(mid);changed=true;}}
   if(!changed){refined.push(...ids);continue;}const center=append(ids);for(let j=0;j<boundary.length;j++)refined.push(center,boundary[j],boundary[(j+1)%boundary.length]);
  }
  index=refined;
 }
 const count=position.length/3;
 const neighbors=Array.from({length:count},()=>new Set()),edgeCounts=new Map();
 for(let t=0;t<index.length;t+=3)for(let j=0;j<3;j++){const a=index[t+j],b=index[t+(j+1)%3],key=a<b?a+','+b:b+','+a;neighbors[a].add(b);neighbors[b].add(a);edgeCounts.set(key,(edgeCounts.get(key)||0)+1);}
 const boundary=new Set();for(const [key,n] of edgeCounts)if(n===1)key.split(',').forEach(v=>boundary.add(+v));
 // Remove interpolation folds before projecting to the measured silhouette.
 for(let pass=0;pass<3;pass++){const next=position.slice();for(let i=0;i<count;i++)if(eligible(i)&&!boundary.has(i)&&neighbors[i].size){for(let a=0;a<3;a++){let sum=0;for(const j of neighbors[i])sum+=position[j*3+a];next[i*3+a]=position[i*3+a]*.65+sum/neighbors[i].size*.35;}}for(let k=0;k<position.length;k++)position[k]=next[k];}
 const direction=i=>{const x=position[i*3]-front.centerX,z=position[i*3+2]-front.centerZ,r=Math.hypot(x,z)||1;return [x/r,z/r,r];};
 for(let i=0;i<count;i++)if(eligible(i)){const target=front.radial(position[i*3],position[i*3+1],position[i*3+2])+margin,[dx,dz,r]=direction(i);if(Number.isFinite(target)&&r<target){position[i*3]=front.centerX+dx*target;position[i*3+2]=front.centerZ+dz*target;}}
 // Smooth radial dents without pulling any vertex back through the body.
 for(let pass=0;pass<4;pass++){const radius=new Float32Array(count);for(let i=0;i<count;i++)radius[i]=direction(i)[2];for(let i=0;i<count;i++)if(eligible(i)&&!boundary.has(i)&&neighbors[i].size){let sum=0;for(const j of neighbors[i])sum+=radius[j];const r=Math.max(radius[i],radius[i]*.5+sum/neighbors[i].size*.5),[dx,dz]=direction(i);position[i*3]=front.centerX+dx*r;position[i*3+2]=front.centerZ+dz*r;}}
 // Check triangle interiors as well as vertices, and lift shared vertices together.
 const samples=[[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]];
 for(let pass=0;pass<8;pass++){
  const lift=new Float32Array(count);let worst=0;
  for(let t=0;t<index.length;t+=3){const ids=index.slice(t,t+3);if(!ids.every(eligible))continue;let deficit=0;
   for(const w of samples){const p=[0,1,2].map(a=>ids.reduce((s,v,k)=>s+position[v*3+a]*w[k],0));deficit=Math.max(deficit,front.radial(p[0],p[1],p[2])+margin-Math.hypot(p[0]-front.centerX,p[2]-front.centerZ));}
   if(deficit>.00005){worst=Math.max(worst,deficit);for(const v of ids)lift[v]=Math.max(lift[v],deficit+.0002*unit);}
  }
  if(!worst)break;for(let i=0;i<count;i++)if(lift[i]){const [dx,dz]=direction(i);position[i*3]+=dx*lift[i];position[i*3+2]+=dz*lift[i];}
 }
 const geometry=new api.BufferGeometry();geometry.setAttribute('position',new api.BufferAttribute(new Float32Array(position),3));geometry.setIndex(index);geometry.computeVertexNormals();const normals=geometry.attributes.normal.array.slice();geometry.dispose();
 const prim={...input,uv:uv?new Float32Array(uv):undefined,position:new Float32Array(position),normal:normals,color:new Float32Array(color),joints:new Uint16Array(joints),weights:new Float32Array(weights),maxDist:new Float32Array(maxDist),soft:soft?.map(a=>new Float32Array(a))||null,index:new Uint16Array(index)};
 return {prim,parents,originalCount};
}
function recolorFitted(fitted,input){
 const color=new Float32Array(fitted.prim.position.length);color.set(input.color);
 fitted.parents.forEach((ids,k)=>{const v=fitted.originalCount+k;for(let a=0;a<3;a++)color[v*3+a]=ids.reduce((s,i)=>s+color[i*3+a],0)/ids.length;});
 return {...fitted.prim,color};
}
function normalizeHatFit(value){const fit={scale:1,x:0,y:0,z:0,rx:0,ry:0,rz:0};for(const key in fit)if(Number.isFinite(value?.[key]))fit[key]=Math.max(key==='scale'?.4:key.length===2?-90:-.3,Math.min(key==='scale'?2.5:key.length===2?90:.3,value[key]));return fit;}
function moveHat(parts,body,design,api,builtin=false){
 const fit=normalizeHatFit(design.hatFit),head=body.headFit;if(!head)return parts;
 const pivot=new api.Vector3(head.centerX,head.top-head.height*.1,head.centerZ),rotation=new api.Quaternion().setFromEuler(new api.Euler(fit.rx*Math.PI/180,fit.ry*Math.PI/180,fit.rz*Math.PI/180));
 return parts.map(part=>{
  if(!['hat','veil'].includes(part.kind)&&!part.name.startsWith('cloth_hat'))return part;
  return {...part,prims:part.prims.map(p=>{const position=p.position.slice(),normal=p.normal.slice(),v=new api.Vector3();for(let i=0;i<position.length;i+=3){v.fromArray(position,i);if(builtin)v.x+=head.centerX;v.sub(pivot).multiplyScalar(fit.scale).applyQuaternion(rotation).add(pivot);v.x+=fit.x;v.y+=fit.y;v.z+=fit.z;v.toArray(position,i);v.fromArray(normal,i).applyQuaternion(rotation).toArray(normal,i);}return {...p,position,normal};})};
 });
}

// Bridge into the original single-file tailor, without changing its cloth solver.
const {getDesign,setDesign,getBody,refresh,ui,originalNormalize,originalParts,originalExport,parseGLB,packGLB,readAccessor}=api;
api.setBodyReader(bytes=>analyzeBody(bytes,api));
const envelopes=new WeakMap(),fittingCache=new WeakMap(),layerEnvelopes=new WeakMap(),waistGeometryCache=new WeakMap();
// Occlude skin covered by an opaque shirt or sleeve; keep neckline, wrists and hands.
// Apply the same mask to the preview and exported body triangles, like the shoe mask.
function hideCoveredSkin(position,index,parts,body,joints,weights){
 if(!joints||!weights)return index;const ranges=[];
 const opaque=kind=>{const f=getDesign().fabric,b=f?.bindings?.[kind],r=f?.materials?.find(r=>r.id===b?.id);return !r?.metadata?.alpha?.transparent;};
 const top=opaque('top')?parts.find(p=>p.kind==='top')?.prims[0]:null,neck=[],hem=[];
 if(top?.uv)for(let i=0;i<top.uv.length/2;i++){const point=Array.from(top.position.subarray(i*3,i*3+3));if(top.uv[i*2]<.00001)neck.push(point);if(top.uv[i*2]>.99999)hem.push(point);}
 const ringY=(ring,x,z)=>{let best=Infinity,y=0;const a=Math.atan2(x-body.J.spine[0],z-body.J.spine[2]);for(const p of ring){const b=Math.atan2(p[0]-body.J.spine[0],p[2]-body.J.spine[2]),d=Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));if(d<best){best=d;y=p[1];}}return y;};
 for(const part of parts){if(part.kind!=='sleeve'||!opaque('sleeve'))continue;const side=part.name.endsWith('_r')?'r':'l',start=body.J['upperarm_'+side],end=body.J['hand_'+side],axis=end.map((v,i)=>v-start[i]),length=Math.hypot(...axis);for(let k=0;k<3;k++)axis[k]/=length;
  const samples=[];for(const p of part.prims){if(!p.uv)continue;let last=-Infinity;for(let i=0;i<p.uv.length;i+=2)last=Math.max(last,p.uv[i]);for(let i=0;i<p.uv.length/2;i++)if(p.uv[i*2]>=last-1e-5)samples.push(axis.reduce((s,v,k)=>s+(p.position[i*3+k]-start[k])*v,0));}
  if(!samples.length)continue;samples.sort((a,b)=>a-b);ranges.push({side,start,axis,end:Math.min(length,samples[Math.floor(samples.length/2)])-.008});
 }
 if(!ranges.length&&!neck.length)return index;const covered=new Int8Array(position.length/3);
 for(let i=0;i<covered.length;i++){let best=0;for(let k=1;k<4;k++)if(weights[i*4+k]>weights[i*4+best])best=k;const name=body.names[joints[i*4+best]];
  if(neck.length&&hem.length&&['chest','spine','hips'].includes(name)){const x=position[i*3],y=position[i*3+1],z=position[i*3+2];if(y>(parts.some(p=>p.kind==='skirt')&&opaque('skirt')?Math.min(ringY(hem,x,z)-.015,body.J.hips[1]-.02):ringY(hem,x,z)-.015)&&y<ringY(neck,x,z)-.005)covered[i]=1;}
  for(const r of ranges){if(name!=='upperarm_'+r.side&&name!=='forearm_'+r.side)continue;const t=r.axis.reduce((s,v,k)=>s+(position[i*3+k]-r.start[k])*v,0);if(t>=-.045&&t<r.end)covered[i]=1;}
 }
 const out=index.slice();for(let i=0;i<out.length;i+=3)if(covered[out[i]]&&covered[out[i+1]]&&covered[out[i+2]])out[i+1]=out[i+2]=out[i];return out;
}
function fitGarments(body,design,parts){
 if(!envelopes.has(body))envelopes.set(body,createChestEnvelope(body));
 let front=envelopes.get(body),surface=body.torsoTriangles||[];
 const output=new Map();
 // Fit each layer over the already fitted inner layer, avoiding coincident cloth faces.
 for(const kind of ['top','vest','tabard']){
  const group=parts.filter(part=>part.kind===kind&&!(kind==='tabard'&&part.name.endsWith('back'))),supports=[];
  for(const part of group){const clearance=kind==='top'?design.top.clearance||.01:.002,simple=api.getQuality?.()==='simple';
   const prims=part.prims.map(p=>{
    let saved=fittingCache.get(p.position);
    if(!saved||saved.body!==body||saved.clearance!==clearance||saved.front!==front||saved.simple!==simple){saved={body,clearance,front,simple,fitted:fitChestPrimitive(p,body,front,clearance,api,simple)};fittingCache.set(p.position,saved);}
    supports.push(saved.fitted.prim);return recolorFitted(saved.fitted,p);
   });output.set(part,{...part,prims});
  }
  if(!supports.length)continue;
  const key=supports[supports.length-1].position;let layer=layerEnvelopes.get(key);
  if(!layer){const triangles=[];for(const p of supports)for(let k=0;k<p.index.length;k+=3){const points=[p.index[k],p.index[k+1],p.index[k+2]].map(i=>Array.from(p.position.subarray(i*3,i*3+3)));triangles.push({points,offset:0});}
   surface=surface.concat(triangles);layer={surface,front:createChestEnvelope({...body,torsoTriangles:surface})};layerEnvelopes.set(key,layer);
  }
  front=layer.front;surface=layer.surface;
 }
 const originalTop=parts.find(p=>p.kind==='top')?.prims[0],fittedTop=output.get(parts.find(p=>p.kind==='top'))?.prims[0];
 const hem=p=>{const points=[];if(p?.uv)for(let i=0;i<p.uv.length/2;i++)if(p.uv[i*2]>.99999)points.push({v:p.uv[i*2+1],p:Array.from(p.position.subarray(i*3,i*3+3))});return points;};
 const oldHem=hem(originalTop),newHem=hem(fittedTop),nearest=(ring,v)=>ring.reduce((a,b)=>Math.min(Math.abs(b.v-v),1-Math.abs(b.v-v))<Math.min(Math.abs(a.v-v),1-Math.abs(a.v-v))?b:a).p;
 return parts.map(part=>{const result=output.get(part)||part;if(part.kind!=='skirt'||!oldHem.length||!newHem.length)return result;
  return {...result,prims:result.prims.map(p=>{if(!p.uv)return p;const cached=waistGeometryCache.get(p.position);if(cached?.top===fittedTop.position)return {...p,position:cached.position,normal:cached.normal};const position=p.position.slice();for(let i=0;i<p.uv.length/2;i++){const blend=Math.max(0,1-p.uv[i*2]/.12);if(!blend)continue;const a=nearest(oldHem,p.uv[i*2+1]),b=nearest(newHem,p.uv[i*2+1]);for(let k=0;k<3;k++)position[i*3+k]+=(b[k]-a[k]+(k===1?.003:0))*blend;}
   const g=new api.BufferGeometry();g.setAttribute('position',new api.BufferAttribute(position,3));g.setIndex(new api.BufferAttribute(p.index,1));g.computeVertexNormals();const normal=g.attributes.normal.array.slice();g.dispose();waistGeometryCache.set(p.position,{top:fittedTop.position,position,normal});return {...p,position,normal};})};
 });
}
let cache=null;
function generated(body,design){
 const key=JSON.stringify([design.accessories,design.hat.on,design.shoes.on,design.cape.on,design.hood]);
 if(!cache||cache.body!==body||cache.key!==key)cache={body,key,...generate(body,design)};
 return cache;
}
api.setNormalize(input=>{const design=originalNormalize(input);design.accessories=normalize(input?.accessories);design.hatFit=normalizeHatFit(input?.hatFit);design.top.clearance=Number.isFinite(input?.top?.clearance)?Math.max(.004,Math.min(.05,input.top.clearance)):.01;return design;});
api.setParts((body,fit,parts,design,weak)=>{
 const result=originalParts(body,fit,parts,design,weak).filter(p=>!(design.accessories?.hat&&['hat','veil'].includes(p.kind))&&!(design.accessories?.shoes&&['shoes','strap'].includes(p.kind)));
 return fitGarments(body,design,moveHat(result,body,design,api,true).concat(moveHat(generated(body,design).parts,body,design,api)));
});
api.setExport((body,parts)=>{
 const bytes=originalExport(body,parts),boxes=generated(body,getDesign()).boxes;
 const glb=parseGLB(bytes);
 // New garment vertices share the primary body mesh's frame and skin, including assembled GLBs.
 for(const node of glb.js.nodes)if(node.mesh!==undefined&&String(node.name||'').startsWith('cloth_')){node.skin=body.skinIndex??0;if(body.bodyMatrix)node.matrix=body.bodyMatrix;}

 for(const node of glb.js.nodes){
  if(node.mesh===undefined||String(node.name||'').startsWith('cloth_')||node.skin!==body.skinIndex)continue;
  for(const prim of glb.js.meshes[node.mesh].primitives){
   if(prim.indices===undefined)continue;
   const position=readAccessor(glb,prim.attributes.POSITION),index=readAccessor(glb,prim.indices),masked=hideCoveredSkin(position,hideFeet(position,index,boxes),parts,body,prim.attributes.JOINTS_0===undefined?null:readAccessor(glb,prim.attributes.JOINTS_0),prim.attributes.WEIGHTS_0===undefined?null:readAccessor(glb,prim.attributes.WEIGHTS_0));
   const a=glb.js.accessors[prim.indices],view=glb.js.bufferViews[a.bufferView],size=index.BYTES_PER_ELEMENT,stride=view.byteStride||size,offset=(view.byteOffset||0)+(a.byteOffset||0),data=new DataView(glb.bin.buffer,glb.bin.byteOffset);
   for(let k=0;k<masked.length;k++)data[size===4?'setUint32':size===2?'setUint16':'setUint8'](offset+k*stride,masked[k],true);
  }
 }
 return packGLB(glb.js,glb.bin);
});
api.afterRefresh(()=>{
 const body=getBody();if(!body)return;
 const boxes=generated(body,getDesign()).boxes;
 api.bodyMeshes().forEach(mesh=>{
  const g=mesh.geometry;if(!g.index||mesh.name!==body.g.js.nodes[body.nodeIndex].name)return;
  if(!g.userData.tailorOriginalIndex)g.userData.tailorOriginalIndex=g.index.array.slice();
  g.index.array.set(hideCoveredSkin(g.attributes.position.array,hideFeet(g.attributes.position.array,g.userData.tailorOriginalIndex,boxes),api.getParts(),body,g.attributes.skinIndex?.array,g.attributes.skinWeight?.array));g.index.needsUpdate=true;
 });
});
function choose(kind,value){
 const design=JSON.parse(JSON.stringify(getDesign()));design.accessories??=normalize(null);
 design.accessories[kind]=value;design[kind].on=true;setDesign(design);
}
function slider(kind,key,label,min,max,step,fit=false){
 const state=getDesign().accessories[kind],params=fit?state.fit:state.parameters;
 const row=ui.el('div',{class:'field'}),input=ui.el('input',{type:'range',min,max,step,'aria-label':label}),output=ui.el('output',{});
 input.value=params[key];output.textContent=Number(params[key]).toFixed(step===1?0:2);
 input.oninput=()=>{params[key]=+input.value;output.textContent=Number(input.value).toFixed(step===1?0:2);refresh();};
 input.onchange=()=>api.commit();row.append(ui.el('span',{},label),input,output);return row;
}
function hatControls(){
 const design=getDesign(),fit=design.hatFit;
 if(!design.hat.on)return [];
 const fields=[['scale','大きさ',.4,2.5,.01],['x','左右',-.3,.3,.001],['y','上下',-.3,.3,.001],['z','前後',-.3,.3,.001],['rx','傾き（前後）',-90,90,1],['ry','向き',-90,90,1],['rz','傾き（左右）',-90,90,1]];
 return [ui.heading('帽子の位置・角度'),ui.button('頭の上へ自動配置',()=>{const d=JSON.parse(JSON.stringify(getDesign()));d.hatFit=normalizeHatFit(null);if(d.accessories?.hat)d.accessories.hat.fit={scale:1,up:0,forward:0};setDesign(d);}),ui.note(getBody()?.headFit?.estimated?'このデータには頭の形状がないため、位置を推定しています。頭を合体したGLBを開くと、その形状に合わせます。':'読み込んだ頭の位置と大きさに自動で合わせます。必要に応じて微調整できます。'),...fields.map(([key,label,min,max,step])=>{
  const row=ui.el('div',{class:'field'}),input=ui.el('input',{type:'range',min,max,step,'aria-label':label}),output=ui.el('output',{}),format=v=>key==='scale'?Number(v).toFixed(2):key.length===2?Math.round(v)+'°':(v*100).toFixed(1)+' cm';input.value=fit[key];output.textContent=format(fit[key]);input.oninput=()=>{fit[key]=+input.value;output.textContent=format(fit[key]);refresh();};input.onchange=()=>api.commit();row.append(ui.el('span',{},label),input,output);return row;
 })];
}
api.extendPanel('top',original=>{
 const d=getDesign(),input=ui.el('input',{type:'range',min:.004,max:.05,step:.001,'aria-label':'胸まわりの余裕'}),output=ui.el('output',{});input.value=d.top.clearance;output.textContent=(d.top.clearance*100).toFixed(1)+' cm';input.oninput=()=>{d.top.clearance=+input.value;output.textContent=(d.top.clearance*100).toFixed(1)+' cm';refresh();};input.onchange=()=>api.commit();
 return [...original(),ui.heading('体型へのフィット'),ui.el('div',{class:'field'},ui.el('span',{},'胸まわりの余裕'),input,output),ui.note('胸の張り出しに合わせ、服の網目と面の食い込みを自動補正します。動かしたときに触れる場合は余裕を増やしてください。')];
});
for(const kind of ['hat','shoes'])api.extendPanel(kind,original=>{
 const design=getDesign(),state=design.accessories?.[kind];
 const source=ui.el('select',{'aria-label':'素材の作成元'});
 for(const [value,label] of [['tailor','仕立て屋'],['boushi','帽子屋と靴屋']])source.append(ui.el('option',{value},label));
 source.value=state?'boushi':'tailor';source.onchange=()=>choose(kind,source.value==='boushi'?{parameters:{...(kind==='hat'?DEF:SD)},fit:{scale:1,up:0,forward:0}}:null);
 const sourceRow=ui.el('div',{class:'field'},ui.el('span',{},'素材'),source);
 const presetRow=ui.el('div',{class:'row'},...Object.entries(presets[kind]).map(([name,parameters])=>ui.button(name,()=>choose(kind,{parameters:{...parameters},fit:{scale:1,up:0,forward:0}}))));
 if(!state)return [sourceRow,...original(),...(kind==='hat'?hatControls():[]),ui.heading('帽子屋と靴屋の見本'),presetRow];
 const out=[sourceRow,ui.wear(kind),ui.heading('帽子屋と靴屋の見本'),presetRow];
 if(!design[kind].on)return out;
 if(kind==='hat'&&design.cape.on&&design.hood.on&&design.hood.pose==='up')out.push(ui.note('フードをかぶっているので、帽子は表示していません。'));
 out.push(ui.heading('形・飾り'),...sliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step)));
 out.push(ui.heading('色'));
 for(const [key,label] of kind==='hat'?[['col','帽子の地'],['band','帯']]:[['col','靴の地'],['soleCol','靴底・折り返し']]){
  const color=ui.el('input',{type:'color','aria-label':label});color.value=state.parameters[key];color.oninput=()=>{state.parameters[key]=color.value;refresh();};color.onchange=()=>api.commit();
  out.push(ui.el('label',{class:'row'},label,color));
 }
 if(kind==='hat')out.push(...hatControls());else out.push(ui.heading('試着位置'),...fitSliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step,true)));
 return out;
});
const input=ui.el('input',{type:'file',accept:'.json,application/json',hidden:true});document.body.append(input);
input.onchange=async()=>{
 const file=input.files[0];input.value='';if(!file)return;
 try{const accessories=fromPack(JSON.parse(await file.text())),design=JSON.parse(JSON.stringify(getDesign()));design.accessories=accessories;
  for(const kind of ['hat','shoes'])if(accessories[kind])design[kind].on=true;
  setDesign(design);api.status('帽子・靴の設定を読み込みました：'+file.name);
 }catch(error){api.status(error.message,true);}
};
api.extendPanel('design',original=>[...original(),ui.heading('帽子屋と靴屋の素材'),ui.button('attach.json を読み込む',()=>input.click()),ui.note('書き出しパックのZIPを展開し、attach.json を選ぶと、作成した帽子・靴の形、色、試着位置を引き継げます。')]);
return {normalize,generate,fromPack,hideFeet,analyzeBody,createChestEnvelope,fitChestPrimitive,normalizeHatFit,moveHat};

};
