import {readFile} from 'node:fs/promises';import{GLTFLoader}from'three/examples/jsm/loaders/GLTFLoader.js';import{MeshoptDecoder}from'three/examples/jsm/libs/meshopt_decoder.module.js';import{AnimationMixer,Texture,Vector3}from'three';
const l=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({name:'no-images',loadTexture:()=>Promise.resolve(new Texture())}));
async function load(p){const b=await readFile('public/models/characters/real/'+p);return l.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')}
const g=await load('ch17.glb'),a=await load('anim/idle.glb');const mix=new AnimationMixer(g.scene);mix.clipAction(a.animations[0]).play();mix.setTime(1);g.scene.updateMatrixWorld(true);let hand;g.scene.traverse(o=>{if(o.name.endsWith('LeftHand'))hand=o});
hand.traverse(o=>{if(o.isBone)console.log(o.name,'pos',o.position.toArray().map(x=>+x.toFixed(4)),'quat',o.quaternion.toArray().map(x=>+x.toFixed(3)),'inHand',hand.worldToLocal(o.getWorldPosition(new Vector3())).toArray().map(x=>+x.toFixed(4)))});

