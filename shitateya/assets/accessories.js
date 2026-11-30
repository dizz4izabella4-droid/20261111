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
   g.scale(scale,scale,scale);g.translate(...origin);g.computeVertexNormals();
   const position=g.attributes.position.array.slice(),normal=g.attributes.normal.array.slice(),count=position.length/3;
   const joints=new Uint16Array(count*4),weights=new Float32Array(count*4),color=new Float32Array(count*3);
   for(let v=0;v<count;v++){joints[v*4]=joint;weights[v*4]=1;color.set(mesh.material.color.toArray(),v*3);}
   const index=g.index?new Uint16Array(g.index.array):Uint16Array.from({length:count},(_,v)=>v);
   g.dispose();return {position,normal,joints,weights,color,index,maxDist:new Float32Array(count),soft:null,mat:mesh.material.color.getHexString()==='e6c15a'?'trim_gold':'cloth_double'};
  });
  parts.push({name,kind:bone==='head'?'hat':'shoes',prims});
 };
 if(state.hat&&design.hat.on&&!(design.cape.on&&design.hood.on&&design.hood.pose==='up')){
  const {parameters:p,fit}=state.hat, headH=body.H-body.J.head[1],scale=headH*.39*1.18/p.crownR*fit.scale;
  const meshes=hatMeshes(p);convert(meshes,'cloth_boushi_hat','head',scale,[body.J.head[0],body.H-.4*headH+fit.up*headH,body.J.head[2]+(.04+fit.forward)*headH]);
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

// Bridge into the original single-file tailor, without changing its cloth solver.
const {getDesign,setDesign,getBody,refresh,ui,originalNormalize,originalParts,originalExport,parseGLB,packGLB,readAccessor}=api;
let cache=null;
function generated(body,design){
 const key=JSON.stringify([design.accessories,design.hat.on,design.shoes.on,design.cape.on,design.hood]);
 if(!cache||cache.body!==body||cache.key!==key)cache={body,key,...generate(body,design)};
 return cache;
}
api.setNormalize(input=>{const design=originalNormalize(input);design.accessories=normalize(input?.accessories);return design;});
api.setParts((body,fit,parts,design,weak)=>{
 const result=originalParts(body,fit,parts,design,weak).filter(p=>!(design.accessories?.hat&&['hat','veil'].includes(p.kind))&&!(design.accessories?.shoes&&['shoes','strap'].includes(p.kind)));
 return result.concat(generated(body,design).parts);
});
api.setExport((body,parts)=>{
 const bytes=originalExport(body,parts),boxes=generated(body,getDesign()).boxes;
 if(!boxes.length)return bytes;
 const glb=parseGLB(bytes);
 for(const node of glb.js.nodes){
  if(node.mesh===undefined||String(node.name||'').startsWith('cloth_'))continue;
  for(const prim of glb.js.meshes[node.mesh].primitives){
   if(prim.indices===undefined)continue;
   const position=readAccessor(glb,prim.attributes.POSITION),index=readAccessor(glb,prim.indices),masked=hideFeet(position,index,boxes);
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
  const g=mesh.geometry;if(!g.index)return;
  if(!g.userData.tailorOriginalIndex)g.userData.tailorOriginalIndex=g.index.array.slice();
  g.index.array.set(hideFeet(g.attributes.position.array,g.userData.tailorOriginalIndex,boxes));g.index.needsUpdate=true;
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
for(const kind of ['hat','shoes'])api.extendPanel(kind,original=>{
 const design=getDesign(),state=design.accessories?.[kind];
 const source=ui.el('select',{'aria-label':'素材の作成元'});
 for(const [value,label] of [['tailor','仕立て屋'],['boushi','帽子屋と靴屋']])source.append(ui.el('option',{value},label));
 source.value=state?'boushi':'tailor';source.onchange=()=>choose(kind,source.value==='boushi'?{parameters:{...(kind==='hat'?DEF:SD)},fit:{scale:1,up:0,forward:0}}:null);
 const sourceRow=ui.el('div',{class:'field'},ui.el('span',{},'素材'),source);
 const presetRow=ui.el('div',{class:'row'},...Object.entries(presets[kind]).map(([name,parameters])=>ui.button(name,()=>choose(kind,{parameters:{...parameters},fit:{scale:1,up:0,forward:0}}))));
 if(!state)return [sourceRow,...original(),ui.heading('帽子屋と靴屋の見本'),presetRow];
 const out=[sourceRow,ui.wear(kind),ui.heading('帽子屋と靴屋の見本'),presetRow];
 if(!design[kind].on)return out;
 if(kind==='hat'&&design.cape.on&&design.hood.on&&design.hood.pose==='up')out.push(ui.note('フードをかぶっているので、帽子は表示していません。'));
 out.push(ui.heading('形・飾り'),...sliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step)));
 out.push(ui.heading('色'));
 for(const [key,label] of kind==='hat'?[['col','帽子の地'],['band','帯']]:[['col','靴の地'],['soleCol','靴底・折り返し']]){
  const color=ui.el('input',{type:'color','aria-label':label});color.value=state.parameters[key];color.oninput=()=>{state.parameters[key]=color.value;refresh();};color.onchange=()=>api.commit();
  out.push(ui.el('label',{class:'row'},label,color));
 }
 out.push(ui.heading('試着位置'),...fitSliders[kind].map(([key,label,min,max,step])=>slider(kind,key,label,min,max,step,true)));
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
return {normalize,generate,fromPack,hideFeet};

};
