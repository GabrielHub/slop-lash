import * as T from "three";

function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function halo(stops: string[]) {
  return paint(128, 128, (c) => {
    const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 128, 128);
  });
}

function skyline() {
  return paint(1920, 1080, (c) => {
    c.scale(1.5, 1.5);
    const sky = c.createLinearGradient(0, 0, 0, 194);
    sky.addColorStop(0, "#423073");
    sky.addColorStop(0.4, "#e45686");
    sky.addColorStop(0.76, "#ffa969");
    sky.addColorStop(1, "#ffebbf");
    c.fillStyle = sky;
    c.fillRect(0, 0, 1280, 720);
    const haze = c.createRadialGradient(640, 150, 34, 640, 150, 265);
    haze.addColorStop(0, "#fff392");
    haze.addColorStop(0.35, "#ffa348ba");
    haze.addColorStop(1, "#ff633000");
    c.fillStyle = haze;
    c.fillRect(0, 0, 1280, 340);
    c.fillStyle = "#fffae1";
    c.beginPath();
    c.arc(640, 158, 56, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 38; i++) {
      const x = (i * 119) % 1250;
      const y = 4 + ((i * 43) % 136);
      c.fillStyle = i % 2 ? "#ffae894c" : "#ffe47860";
      c.beginPath();
      c.ellipse(x, y, 10 + ((i * 7) % 64), 1.8, -0.016, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#99518865";
    for (let i = 0; i < 81; i++) {
      const x = i * 16;
      if (Math.abs(x - 633) < 84) continue;
      const top = 90 + ((i * 29) % 47);
      c.fillRect(x, top, 15, 120);
      c.fillRect(x + 4, top - 6, 9, 8);
    }
  });
}

// A nearer layer just outside the back wall moves against the sunset on
// camera punches. Keep a gap around the sun and the middle of the net.
function waterfront() {
  return paint(1920, 180, (c) => {
    const shade = c.createLinearGradient(0, 0, 0, 154);
    shade.addColorStop(0, "#59316a");
    shade.addColorStop(1, "#253063");
    for (let i = 0; i < 54; i++) {
      const x = i * 36;
      if (Math.abs(x - 945) < 108) continue;
      const top = 35 + ((i * 43) % 74);
      c.fillStyle = shade;
      c.fillRect(x, top, 34, 156);
      c.fillRect(x + 8, top - 5, 18, 6);
      c.fillStyle = "#ff8e7391";
      c.fillRect(x, top, 34, 2);
      c.fillRect(x + (x < 960 ? 32 : 0), top, 2, 122);
      for (let w = 0; w < 36; w++) {
        if ((i * 7 + w * 13) % 8 < 4) continue;
        c.fillStyle = w % 3 ? "#ffd99a" : "#ff9797";
        c.fillRect(x + 5 + (w % 4) * 7, top + 8 + Math.floor(w / 4) * 9, 4, 5);
      }
    }
    for (const x of [152, 314, 643, 766, 1154, 1277, 1606, 1768]) {
      c.save();
      c.translate(x, 154);
      c.scale(x < 960 ? 1 : -1, 1);
      c.fillStyle = "#322551";
      c.beginPath();
      c.moveTo(-7, 0);
      c.quadraticCurveTo(-10, -48, 18, -106);
      c.quadraticCurveTo(-1, -49, 6, 0);
      c.fill();
      c.translate(18, -102);
      for (let f = 0; f < 7; f++) {
        c.save();
        if (f > 3) c.scale(-1, 1);
        c.rotate((f % 4) * 0.58 - 0.63);
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(36, -36, 75, 4);
        c.quadraticCurveTo(41, -6, 28, 4);
        c.lineTo(34, -6);
        c.lineTo(0, 0);
        c.fill();
        c.restore();
      }
      c.restore();
    }
  });
}

// Tileable acrylic grit. R and G hold small tangent-space deviations.
// Reuse green for roughness so the grit and the glints stay registered.
function enamel() {
  const n = 128;
  const texels = new Uint8Array(4 * n * n);
  let seed = 347;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < texels.length; i += 4) {
    texels[i] = 104 + 48 * noise();
    texels[i + 1] = 104 + 48 * noise();
    texels[i + 2] = 255;
    texels[i + 3] = 255;
  }
  const map = new T.DataTexture(texels, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(6, 6);
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

function surface() {
  const texture = paint(1792, 1792, (c) => {
    const gradient = c.createLinearGradient(0, 0, 0, 1792);
    gradient.addColorStop(0, "#377ba5");
    gradient.addColorStop(0.36, "#18567f");
    gradient.addColorStop(0.78, "#18477e");
    gradient.addColorStop(1, "#0e254f");
    c.fillStyle = gradient;
    c.fillRect(0, 0, 1792, 1792);
    c.translate(896, 896);
    c.scale(1792 / 21, 1792 / 22);
    const court = c.createRadialGradient(-1, -3, 1, 0, 0, 12);
    court.addColorStop(0, "#2acac7");
    court.addColorStop(0.57, "#0aadc0");
    court.addColorStop(1, "#1374a5");
    c.fillStyle = court;
    c.fillRect(-7, -7.1, 14, 14.2);
    c.fillStyle = "#125a8e70";
    for (const side of [-1, 1]) {
      c.fillRect(side * 5.82, -7.1, side * 1.18, 14.2);
      c.fillRect(-7, side * 3.66, 14, side * 3.44);
    }
    // Feather the perimeter and ground the tape and posts into the court.
    const rail = c.createLinearGradient(0, -10.4, 0, -7.4);
    rail.addColorStop(0, "#0e1548c9");
    rail.addColorStop(1, "#0e154800");
    c.fillStyle = rail;
    c.fillRect(-10, -10.4, 20, 3);
    const net = c.createLinearGradient(0, -0.2, 0, 0.8);
    net.addColorStop(0, "#08295400");
    net.addColorStop(0.45, "#08295451");
    net.addColorStop(1, "#08295400");
    c.fillStyle = net;
    c.fillRect(-7.55, -0.2, 15.1, 1);
    for (const sign of [-1, 1]) {
      const pool = c.createRadialGradient(sign * 9.8, -5, 0, sign * 9.8, -5, 7);
      pool.addColorStop(0, sign === 1 ? "#4bf7ed85" : "#ff8d8457");
      pool.addColorStop(1, "#627cda00");
      c.fillStyle = pool;
      c.fillRect(-10, -10, 20, 20);
      c.fillStyle = sign === 1 ? "#63fffac9" : "#ff896fab";
      c.save();
      c.scale(sign, 1);
      for (let j = 0; j < 6; j++) {
        c.beginPath();
        const y = j * 0.76 - 2;
        c.moveTo(7.55, y);
        c.lineTo(8.18, y - 0.24);
        c.lineTo(8.84, y);
        c.lineTo(8.84, y + 0.24);
        c.lineTo(8.18, y);
        c.lineTo(7.55, y + 0.24);
        c.fill();
      }
      c.restore();
    }
    c.fillStyle = "#c3ffff0b";
    for (let x = -10; x < 11; x += 0.25) c.fillRect(x, -11, 0.018, 22);
    c.strokeStyle = "#f4ffff";
    c.lineWidth = 0.088;
    c.strokeRect(-7, -7.1, 14, 14.2);
    c.strokeRect(-5.82, -7.1, 11.64, 14.2);
    c.strokeRect(-5.82, -3.66, 11.64, 7.32);
    c.beginPath();
    c.moveTo(0, -3.66);
    c.lineTo(0, 3.66);
    for (const s of [-1, 1]) {
      c.moveTo(0, s * 7.1);
      c.lineTo(0, s * 6.78);
    }
    c.stroke();
    for (const s of [-1, 1]) {
      c.fillStyle = s === 1 ? "#ff8c76" : "#2cf5e1";
      c.fillRect(s * 9.4, -11, s * 0.14, 22);
      c.fillStyle = "#ffffff27";
      for (let j = 0; j < 7; j++) c.fillRect(s * 8.2, -5 + j * 1.44, 0.045, 1.1);
    }
  });
  texture.anisotropy = 4;
  return texture;
}

function banner() {
  const map = paint(1024, 96, (c) => {
    c.fillStyle = "#17234d";
    c.fillRect(0, 0, 1024, 96);
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.font = "italic 900 66px sans-serif";
    c.fillText("SlopServe", 512, 71);
    c.transform(1, 0, -0.28, 1, 0, 0);
    for (let i = 0; i < 9; i++) {
      c.fillStyle = "#ff7969";
      c.fillRect(34 + i * 32, 21, 19, 54);
      c.fillStyle = "#50ffef";
      c.fillRect(744 + i * 32, 21, 19, 54);
    }
  });
  map.anisotropy = 4;
  return map;
}

function netTexture() {
  return paint(1536, 124, (c) => {
    c.fillStyle = "#0d295047";
    c.fillRect(0, 0, 1536, 124);
    c.strokeStyle = "#102045";
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 0; x <= 1536; x += 16) {
      c.moveTo(x, 0);
      c.lineTo(x, 124);
    }
    for (let y = 0; y < 124; y += 15) {
      c.moveTo(0, y);
      c.lineTo(1536, y);
    }
    c.stroke();
    c.fillStyle = "#fffdec";
    c.fillRect(0, 0, 1536, 11);
    c.fillStyle = "#0f295f";
    c.fillRect(0, 117, 1536, 7);
  });
}

/** A single batched stand and four tiers of spectators frame the playing surface. */
export function buildCourt(scene: T.Scene) {
  scene.background = skyline();
  const horizon = new T.Mesh(
    new T.PlaneGeometry(40, 3.75),
    new T.MeshBasicMaterial({ map: waterfront(), transparent: true, depthWrite: false }),
  );
  horizon.position.set(0, 0.6, -13.5);
  horizon.renderOrder = -1;
  scene.add(horizon);
  const grit = enamel();
  const floor = new T.Mesh(
    new T.PlaneGeometry(21, 22),
    new T.MeshStandardMaterial({
      map: surface(),
      normalMap: grit,
      normalScale: new T.Vector2(0.14, 0.14),
      roughness: 1,
      roughnessMap: grit,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const mesh = new T.PlaneGeometry(15, 1.17, 28);
  const edge = mesh.getAttribute("position");
  for (let i = 0; i < edge.count; i++) {
    if (edge.getY(i) > 0) edge.setY(i, edge.getY(i) - 0.085 * (1 - (edge.getX(i) / 7.5) ** 2));
  }
  const net = new T.Mesh(
    mesh,
    new T.MeshBasicMaterial({ map: netTexture(), transparent: true, depthWrite: false }),
  );
  net.position.y = 0.585;
  scene.add(net);
  const signs = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: banner() }),
    9,
  );
  let sign = 0;
  const blocks: [number, number, number, number, number, number, string][] = [];
  const fans: [number, number, number, string][] = [];
  const bulbs = halo(["#ffffff", "#b6ffff5a", "#84ccff00"]);
  const colors = ["#fff7cd", "#ff9ba8", "#54d6f7", "#ffb359", "#bba2ff", "#3feccc"];
  for (const s of [-1, 1]) {
    const pole = s * 7.56;
    blocks.push(
      [pole, 0.62, 0, 0.24, 1.24, 0.28, "#101734"],
      [pole, 1.25, 0, 0.28, 0.09, 0.3, "#fff9c4"],
      [pole, 0.17, 0, 0.27, 0.14, 0.3, "#ff726b"],
    );
    const side = s === -1 ? "#ff735d" : "#46efe6";
    blocks.push(
      [10.15 * s, 0.56, 0, 0.56, 1.12, 22, "#152648"],
      [10.15 * s, 1.15, 0, 0.59, 0.09, 22, side],
    );
    for (let i = 0; i < 3; i++) {
      signs.setMatrixAt(
        sign++,
        new T.Matrix4()
          .makeRotationY((-s * Math.PI) / 2)
          .scale(new T.Vector3(6.9, 0.74, 1))
          .setPosition(9.85 * s, 0.59, -7 + i * 7),
      );
    }
    signs.setMatrixAt(
      sign++,
      new T.Matrix4().makeScale(5, 0.76, 1).setPosition(s * 7.53, 0.54, -10.13),
    );
    for (let row = 0; row < 4; row++) {
      const x = s * (10.85 + row * 0.76);
      const y = 1.05 + row * 0.55;
      blocks.push([x, y - 0.37, 0, 1.24, 0.8, 23, row % 2 ? "#244269" : "#3c4071"]);
      for (let i = 0; i < 33; i++) {
        fans.push([
          x,
          y + 0.22,
          -10.5 + i * 0.67 + (row % 2) * 0.32,
          colors[(i * 5 + row * 7) % 6],
        ]);
      }
    }
    const bx = s * 13.7;
    blocks.push([bx, 3.7, -9.7, 3.4, 1.29, 0.32, "#1d3358"]);
    for (let j = 0; j < 12; j++) {
      blocks.push([
        bx - 1.38 + (j % 6) * 0.55,
        3.44 + Math.floor(j / 6) * 0.53,
        -9.5,
        0.44,
        0.394,
        0.11,
        "#fff",
      ]);
    }
    const flare = new T.Sprite(
      new T.SpriteMaterial({
        map: bulbs,
        opacity: 0.77,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    flare.position.set(bx, 3.7, -9.34);
    flare.scale.set(7.4, 4.2, 1);
    scene.add(flare);
  }
  signs.setMatrixAt(sign, new T.Matrix4().makeScale(4.4, 0.76, 1).setPosition(0, 0.54, -10.13));
  scene.add(signs);
  blocks.push(
    [0, 0.52, -10.5, 21, 1.05, 0.69, "#12204b"],
    [0, 1.06, -10.5, 21, 0.07, 0.71, "#83feff"],
  );
  const stands = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), blocks.length);
  blocks.forEach(([x, y, z, w, h, d, color], i) => {
    stands.setMatrixAt(i, new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    stands.setColorAt(i, new T.Color(color));
  });
  scene.add(stands);
  // Share a phase per spectator across their features, so each fan
  // bobs as a unit while a wave rolls from the back to the near stand.
  const wave = { value: new T.Vector2() };
  function section(detail: number, count: number) {
    const head = new T.SphereGeometry(1, detail, detail - 2);
    const material = new T.MeshLambertMaterial();
    const offset = new T.InstancedBufferAttribute(new Float32Array(count), 1);
    head.setAttribute("wavePhase", offset);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.crowdWave = wave;
      shader.vertexShader =
        `uniform vec2 crowdWave;
        attribute float wavePhase;\n` +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        float swing = .5 + .5 * sin(crowdWave.x + wavePhase);
        transformed.y += swing * swing * crowdWave.y / length(instanceMatrix[1].xyz);
      `,
        );
    };
    const group = new T.InstancedMesh(head, material, count);
    scene.add(group);
    let cursor = 0;
    return (
      i: number,
      color: string,
      dx: number,
      dy: number,
      dz: number,
      w: number,
      h: number,
      d: number,
    ) => {
      const [x, y, z] = fans[i];
      group.setMatrixAt(
        cursor,
        new T.Matrix4().makeScale(w, h, d).setPosition(x + dx, y + dy, z + dz),
      );
      group.setColorAt(cursor, new T.Color(color));
      offset.setX(cursor, z * 0.7 + (i % 4) * 0.28);
      cursor++;
    };
  }
  const body = section(8, fans.length);
  const features = section(5, fans.length * 7);
  fans.forEach(([x, , , color], i) => {
    const inward = -Math.sign(x);
    const h = 0.27 + 0.033 * (i % 3);
    body(i, color, 0, 0, 0, 0.282, h, 0.282);
    const dark = "#23163a";
    for (const s of [-1, 1]) {
      // Cheering paws, round ears and a pair of dark oval eyes.
      features(
        i,
        color,
        inward * 0.146,
        i % 5 === 0 ? 0.115 : -0.05,
        0.055 + 0.22 * s,
        0.087,
        0.1,
        0.091,
      );
      features(i, color, -0.082 * inward * s, h * 0.87, 0.128 * s, 0.092, 0.092, 0.092);
      features(
        i,
        dark,
        inward * (0.17 + 0.067 * s),
        h * 0.21,
        0.206 - 0.064 * s,
        0.042,
        0.054,
        0.042,
      );
    }
    features(i, dark, inward * 0.202, -0.023, 0.21, 0.035, 0.027 + 0.024 * (i % 2), 0.035);
  });
  const key = new T.DirectionalLight(0xffddaf, 2.33);
  key.position.set(-4, 12, -8);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -12,
    right: 12,
    top: 12,
    bottom: -12,
    near: 0.1,
    far: 35,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.024;
  key.shadow.bias = -0.0005;
  const rim = new T.DirectionalLight(0xd8eeff, 1.64);
  rim.position.set(5, 4, 8);
  scene.add(key, rim, new T.HemisphereLight(0xfff7ec, 0xc7b9ff, 1.67));
  return (time: number, cheer: boolean, reduced: boolean) => {
    wave.value.set(time * 0.009, reduced ? 0 : cheer ? 0.26 : 0.06);
  };
}
