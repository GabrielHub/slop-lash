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
    const sky = c.createLinearGradient(0, 0, 0, 192);
    sky.addColorStop(0, "#563986");
    sky.addColorStop(0.4, "#ea5c95");
    sky.addColorStop(0.78, "#ffa74e");
    sky.addColorStop(1, "#ffdea4");
    c.fillStyle = sky;
    c.fillRect(0, 0, 1280, 720);
    const sunset = c.createRadialGradient(640, 156, 38, 640, 156, 231);
    sunset.addColorStop(0, "#ffd780");
    sunset.addColorStop(1, "#fd5a8c00");
    c.fillStyle = sunset;
    c.fillRect(0, 0, 1280, 350);
    c.fillStyle = "#fff7b8";
    c.beginPath();
    c.arc(640, 160, 51, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffe7da9c";
    for (let i = 0; i < 37; i++) {
      const x = (i * 119) % 1250;
      const y = (i * 43) % 137;
      c.beginPath();
      c.ellipse(x, y, 6 + (i % 5) * 11, 1.1, 0, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 54; i++) {
      const x = i * 25;
      if (Math.abs(x - 628) < 68) continue;
      const top = 102 + ((i * 37) % 62);
      c.fillStyle = i % 2 ? "#6b487e" : "#55396e";
      c.fillRect(x, top, 24, 120);
      c.fillRect(x + 3, top - 5, 12, 6);
      c.fillStyle = "#ffd49c";
      for (let w = 0; w < 24; w++)
        if ((w * 13 + i) % 7 < 3)
          c.fillRect(x + 2 + (w % 4) * 6, top + 4 + Math.floor(w / 4) * 7, 3, 2);
    }
  });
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
    c.fillStyle = "#c3ffff14";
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
  const floor = new T.Mesh(
    new T.PlaneGeometry(21, 22),
    new T.MeshLambertMaterial({ map: surface() }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const net = new T.Mesh(
    new T.PlaneGeometry(15, 1.17),
    new T.MeshBasicMaterial({ map: netTexture(), transparent: true, depthWrite: false }),
  );
  net.position.y = 0.585;
  scene.add(net);
  const sign = new T.MeshBasicMaterial({ map: banner() });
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
      const wall = new T.Mesh(new T.PlaneGeometry(6.9, 0.74), sign);
      wall.rotation.y = (-s * Math.PI) / 2;
      wall.position.set(9.85 * s, 0.59, -7 + i * 7);
      scene.add(wall);
    }
    const board = new T.Mesh(new T.PlaneGeometry(5, 0.76), sign);
    board.position.set(s * 7.53, 0.54, -10.13);
    scene.add(board);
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
  const center = new T.Mesh(new T.PlaneGeometry(4.4, 0.76), sign);
  center.position.set(0, 0.54, -10.13);
  scene.add(center);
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
  const spectators = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshLambertMaterial(),
    fans.length,
  );
  const eyes = new T.InstancedMesh(
    new T.SphereGeometry(0.039, 5, 4),
    new T.MeshBasicMaterial({ color: 0x211539 }),
    fans.length * 2,
  );
  fans.forEach(([x, y, z, color], i) => {
    spectators.setMatrixAt(
      i,
      new T.Matrix4().makeScale(0.27, 0.25 + 0.04 * (i % 4), 0.27).setPosition(x, y, z),
    );
    spectators.setColorAt(i, new T.Color(color));
    for (let j = 0; j < 2; j++) {
      eyes.setMatrixAt(
        i * 2 + j,
        new T.Matrix4().makeTranslation(
          x - Math.sign(x) * (0.13 + j * 0.107),
          y + 0.076,
          z + 0.21 - j * 0.113,
        ),
      );
    }
  });
  scene.add(spectators, eyes);
  const key = new T.DirectionalLight(0xffedd8, 2.05);
  key.position.set(-8, 15, 6);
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
  const rim = new T.DirectionalLight(0xffcfdf, 1.86);
  rim.position.set(1, 5, -8);
  scene.add(key, rim, new T.HemisphereLight(0xfff7e9, 0xc0c5ff, 1.82));
  return (cheer: number) => {
    spectators.position.y = eyes.position.y = cheer;
  };
}
