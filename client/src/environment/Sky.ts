import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import type { Scene } from '@babylonjs/core/scene';
import skyUrl from '../assets/textures/sky.webp?url';

/** Drawn as if infinitely far away, behind everything else. */
const VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 view;
uniform mat4 projection;
varying vec3 way;
void main() {
  way = position;
  vec4 place = projection * vec4(mat3(view) * position, 1.0);
  gl_Position = vec4(place.xy, place.w * 0.99999, place.w);
}`;

/** The horizon has the colour of the fog, so what fades away in the distance fades into the sky. */
const FRAGMENT = `
precision highp float;
varying vec3 way;
uniform sampler2D picture;
uniform vec3 horizon;
uniform vec3 zenith;
uniform vec3 glow;
uniform vec3 source;
uniform float stars;
void main() {
  vec3 look = normalize(way);
  float up = max(look.y, 0.0);
  vec2 at = vec2(atan(look.z, look.x) * 0.1591549, asin(min(up, 1.0)) * 0.6366198);
  // The lower half of the picture has the clouds and the upper half the stars.
  vec2 place = vec2(at.x, clamp(at.y, 0.004, 0.996) * 0.5);
  vec2 seen = vec2(texture2D(picture, place, -16.0).r, texture2D(picture, place + vec2(0.0, 0.5), -16.0).r);
  float clear = smoothstep(0.05, 0.5, up);
  float clouds = seen.r * smoothstep(0.04, 0.3, up);
  float near = max(dot(look, source), 0.0);
  vec3 color = mix(horizon, zenith, clear * 0.9);
  color = mix(color, horizon * 1.15 + glow * 0.12, clouds * 0.75);
  color += glow * (pow(near, 24.0) * 0.18 + pow(near, 500.0) * 0.35) * (1.0 - clouds * 0.5) * clear;
  // At night the light comes from the moon, which has an edge.
  float moon = smoothstep(0.99955, 0.9997, near) * stars;
  color += (seen.g * stars * clear + moon * vec3(0.75, 0.78, 0.8)) * (1.0 - clouds * 0.85);
  gl_FragColor = vec4(color, 1.0);
}`;

/** Clouds, the sun, the moon and the stars. One picture and hardly any work for each pixel. */
export class Sky {
  private readonly dome: Mesh;
  private readonly material: ShaderMaterial;

  constructor(scene: Scene) {
    this.material = new ShaderMaterial(
      'sky',
      scene,
      { vertexSource: VERTEX, fragmentSource: FRAGMENT },
      {
        attributes: ['position'],
        uniforms: ['view', 'projection', 'horizon', 'zenith', 'glow', 'source', 'stars'],
        samplers: ['picture'],
      },
    );
    this.material.backFaceCulling = false;
    this.material.disableDepthWrite = true;
    this.dome = CreateSphere('sky', { diameter: 2, segments: 8 }, scene);
    this.dome.material = this.material;
    this.dome.isPickable = false;
    this.dome.alwaysSelectAsActiveMesh = true;
    this.dome.doNotSyncBoundingInfo = true;
    this.dome.applyFog = false;
    this.dome.freezeWorldMatrix();
    // Until the picture is here, the plain colour behind everything has to do.
    this.dome.setEnabled(false);
    const picture = new Texture(skyUrl, scene, {
      invertY: true,
      onLoad: () => {
        picture.wrapV = Texture.CLAMP_ADDRESSMODE;
        this.material.setTexture('picture', picture);
        this.dome.setEnabled(true);
      },
    });
  }

  update(options: {
    readonly horizon: Color3;
    readonly zenith: Color3;
    /** The light of the sun or moon, and where it goes. */
    readonly glow: Color3;
    readonly direction: Vector3;
    /** 0 by day, 1 at night. */
    readonly stars: number;
  }): void {
    this.material.setColor3('horizon', options.horizon);
    this.material.setColor3('zenith', options.zenith);
    this.material.setColor3('glow', options.glow);
    this.material.setVector3('source', options.direction.scale(-1).normalize());
    this.material.setFloat('stars', options.stars);
  }
}
