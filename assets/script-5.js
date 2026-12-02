
(async () => {
  const gallery = document.querySelector('.preview-gallery');
  let canvas = gallery.querySelector('canvas');
  const images = [...document.querySelectorAll('.preview-sources img')];
  // Keep the heading and navigation available while the gallery is offscreen.
  await new Promise(resolve => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      resolve();
    }, {rootMargin: '900px'});
    observer.observe(gallery);
  });
  const frames = new Array(images.length);
  // Upload each photo once. A shared curved mesh replaces hundreds of tiny
  // canvas draws per photo, while multisampling smooths the moving silhouette.
  function meshRenderer(surface) {
    const gl = surface.getContext('webgl', { alpha: true, antialias: true, depth: false, stencil: false });
    if (!gl) return null;
    const program = gl.createProgram();
    if (!program) {
      console.warn('Preview gallery: WebGL program allocation failed. Switching to Canvas 2D.');
      return null;
    }
    const shaders = [
      [gl.VERTEX_SHADER, `
        attribute vec2 corner;
        uniform vec4 layout;
        uniform vec2 card;
        varying mediump vec2 uv;
        void main() {
          float angle = clamp(card.x + (corner.x - 0.5) * card.y, -0.75, 0.75);
          float scale = 1.0 / (1.0 - 0.94 * (1.0 - cos(angle)));
          gl_Position = vec4(layout.z * sin(angle) * scale / layout.x,
            (1.0 - 2.0 * corner.y) * layout.w * scale / layout.y, 0.0, 1.0);
          uv = corner;
        }`],
      [gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying vec2 uv;
        uniform sampler2D photo;
        void main() { gl_FragColor = texture2D(photo, uv); }`]
    ];
    for (const [type, source] of shaders) {
      const shader = gl.createShader(type);
      const stage = type === gl.VERTEX_SHADER ? 'vertex' : 'fragment';
      if (!shader) {
        console.warn(`Preview gallery: WebGL ${stage} shader allocation failed. Switching to Canvas 2D.`);
        gl.deleteProgram(program);
        return null;
      }
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader) || 'The driver returned no compiler log.';
        const listing = source.split('\n').map((line, i) => `${i + 1} | ${line}`).join('\n');
        console.warn(`Preview gallery: WebGL ${stage} shader compilation failed. Switching to Canvas 2D.\n${log}\n${listing}`);
        gl.deleteShader(shader);
        gl.deleteProgram(program);
        return null;
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || 'The driver returned no linker log.';
      console.warn(`Preview gallery: WebGL program link failed. Switching to Canvas 2D.\n${log}`);
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    const vertices = [];
    for (let i = 0; i <= 48; i++) vertices.push(i / 48, 0, i / 48, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    const attribute = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const textures = [];
    function upload(frame, index) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      textures[index] = texture;
    }
    frames.forEach(upload);
    const layout = gl.getUniformLocation(program, 'layout');
    const card = gl.getUniformLocation(program, 'card');
    return {
      upload,
      begin() {
        gl.viewport(0, 0, surface.width, surface.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform4f(layout, width / 2, height / 2, radius, halfHeight);
      },
      photo(index, center, span) {
        gl.bindTexture(gl.TEXTURE_2D, textures[index]);
        gl.uniform2f(card, center, span);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices.length / 2);
      }
    };
  }
  let mesh = meshRenderer(canvas);
  let ctx;
  if (!mesh) {
    ctx = canvas.getContext('2d');
    if (!ctx) {
      // A failed shader can leave this canvas bound to a WebGL context.
      const fallback = canvas.cloneNode(false);
      canvas.replaceWith(fallback);
      canvas = fallback;
      ctx = canvas.getContext('2d');
      if (!ctx) return;
    }
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let pointer = null, lastX = 0, direction = 1;
  const cruiseSpeed = 1 / 4200; // Previews per millisecond.
  const glideTime = 480;
  let speed = cruiseSpeed, dragSpeed = 0, lastMoveTime = 0;
  let visible = false, position = 0, previousTime = 0, request = 0;
  let width, height, spacing, radius, halfHeight;
  const limit = .69;
  const magnification = angle => 1 / (1 - .94 * (1 - Math.cos(angle)));
  const horizontal = angle => width / 2 + radius * Math.sin(angle) * magnification(angle);

  // Caption, counter and progress dashes follow whichever preview is centred.
  const info = gallery.querySelector('.preview-info');
  const countText = gallery.querySelector('.preview-count');
  const nameText = gallery.querySelector('.preview-name');
  const kindText = gallery.querySelector('.preview-kind');
  const dots = gallery.querySelector('.preview-dots');
  const total = images.length;
  images.forEach(() => dots.append(document.createElement('i')));
  let shown = -1, swapTimer = 0, tween = null;
  function updateCaption() {
    const index = ((Math.round(position) % total) + total) % total;
    if (index === shown) return;
    const first = shown === -1;
    shown = index;
    [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === index));
    const apply = () => {
      countText.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0');
      nameText.textContent = images[index].alt;
      kindText.textContent = images[index].dataset.kind || '';
      info.classList.remove('is-changing');
    };
    clearTimeout(swapTimer);
    if (first || reduced.matches) return apply();
    info.classList.add('is-changing');
    swapTimer = setTimeout(apply, 180);
  }
  const running = () => visible && pointer === null && !reduced.matches && !document.hidden;

  function draw() {
    updateCaption();
    if (mesh) mesh.begin();
    else ctx.clearRect(0, 0, width, height);
    const phase = position;
    const first = Math.floor(phase - limit / spacing) - 1;
    const last = Math.ceil(phase + limit / spacing) + 1;
    for (let index = first; index <= last; index++) {
      const frameIndex = ((index % frames.length) + frames.length) % frames.length;
      if (!frames[frameIndex]) continue;
      const center = (index - phase) * spacing;
      const span = spacing * .966;
      const start = center - span / 2;
      const leftAngle = Math.max(-limit, start);
      const rightAngle = Math.min(limit, start + span);
      if (rightAngle <= leftAngle) continue;
      if (mesh) {
        mesh.photo(frameIndex, center, span);
        continue;
      }
      const texture = frames[frameIndex];

      // Give the entire photo one antialiased outline. The image strips bleed
      // past this curve so their individual rectangular ends never show.
      const segments = Math.max(2, Math.ceil((horizontal(rightAngle) - horizontal(leftAngle)) / 12));
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const angle = leftAngle + (rightAngle - leftAngle) * i / segments;
        ctx.lineTo(horizontal(angle), height / 2 - halfHeight * magnification(angle));
      }
      for (let i = segments; i >= 0; i--) {
        const angle = leftAngle + (rightAngle - leftAngle) * i / segments;
        ctx.lineTo(horizontal(angle), height / 2 + halfHeight * magnification(angle));
      }
      ctx.closePath();
      ctx.clip();
      // Project narrow vertical strips of the image onto the inside of a cylinder.
      // The same projection bends the top and bottom edges as the image travels.
      const strips = Math.max(16, Math.ceil(radius * span / 12));
      for (let strip = 0; strip < strips; strip++) {
        const angle = start + span * strip / strips;
        if (Math.abs(angle) > limit + .02) continue;
        const x = horizontal(angle);
        const next = horizontal(angle + span / strips);
        if (next < 0 || x >= width) continue;
        const h = halfHeight * Math.max(magnification(angle), magnification(angle + span / strips)) + 1;
        ctx.drawImage(texture, texture.width * strip / strips, 0, texture.width / strips, texture.height,
          x, height / 2 - h, next - x + .45, 2 * h);
      }
      ctx.restore();
    }
  }
  function tick(time) {
    request = 0;
    const elapsed = previousTime ? Math.min(time - previousTime, 64) : 0;
    if (tween) {
      if (tween.start === null) tween.start = time;
      const t = Math.min(1, (time - tween.start) / tween.duration);
      position = tween.from + (tween.to - tween.from) * (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      previousTime = time;
      if (t >= 1) {
        position = ((tween.to % frames.length) + frames.length) % frames.length;
        tween = null;
        speed = direction * cruiseSpeed;
      }
      draw();
      if (!tween && !running()) return;
      request = requestAnimationFrame(tick);
      return;
    }
    const targetSpeed = direction * cruiseSpeed;
    const excess = speed - targetSpeed;
    const decay = Math.exp(-elapsed / glideTime);
    position = (position + targetSpeed * elapsed + excess * glideTime * (1 - decay)) % frames.length;
    speed = targetSpeed + excess * decay;
    previousTime = time;
    draw();
    request = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(request);
    previousTime = 0;
    if (running() || tween) request = requestAnimationFrame(tick);
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (ctx) ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    radius = width / (2 * Math.sin(limit) * magnification(limit));
    spacing = Math.min(.9, Math.max(Math.min(.5, 620 / (radius * .966)), 380 / width));
    halfHeight = Math.min(height * .394, radius * spacing * .30);
    draw();
  }
  resize();
  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    mesh = meshRenderer(canvas);
    if (mesh) draw();
  });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  function moveBy(amount) {
    position = (position + amount) % frames.length;
    direction = Math.sign(amount);
    draw();
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    tween = null;
    pointer = event.pointerId;
    lastX = event.clientX;
    lastMoveTime = event.timeStamp;
    dragSpeed = 0;
    canvas.setPointerCapture(pointer);
    canvas.classList.add('dragging');
    sync();
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer || event.clientX === lastX) return;
    const distance = (lastX - event.clientX) / (radius * spacing);
    const elapsed = Math.max(1, event.timeStamp - lastMoveTime);
    const measuredSpeed = Math.max(-.008, Math.min(.008, distance / elapsed));
    if (Math.sign(distance) !== Math.sign(dragSpeed)) dragSpeed = 0;
    dragSpeed += (measuredSpeed - dragSpeed) * (1 - Math.exp(-elapsed / 38));
    moveBy(distance);
    lastMoveTime = event.timeStamp;
    lastX = event.clientX;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== pointer) return;
    // A held wheel releases from rest; a flick keeps its recent velocity.
    speed = dragSpeed * Math.exp(-Math.max(0, event.timeStamp - lastMoveTime) / 80);
    pointer = null;
    canvas.classList.remove('dragging');
    sync();
  });
  canvas.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  });
  function step(dir) {
    if (reduced.matches) { moveBy(dir); return; }
    const target = (tween ? tween.to : Math.round(position)) + dir;
    direction = dir;
    tween = { from: position, to: target, start: null, duration: 650 };
    cancelAnimationFrame(request);
    previousTime = 0;
    request = requestAnimationFrame(tick);
  }
  gallery.querySelectorAll('.preview-arrow').forEach(button => {
    button.addEventListener('click', () => step(Number(button.dataset.dir)));
  });
  reduced.addEventListener('change', () => {
    speed = direction * cruiseSpeed;
    draw();
    sync();
  });
  images.forEach(async (image, index) => {
    image.src = image.dataset.src;
    try { await image.decode(); } catch { return; }
    const frame = document.createElement('canvas');
    frame.width = image.naturalWidth;
    frame.height = image.naturalHeight;
    const brush = frame.getContext('2d');
    brush.beginPath();
    brush.roundRect(0, 0, frame.width, frame.height, frame.height * .055);
    brush.clip();
    brush.drawImage(image, 0, 0);
    frames[index] = frame;
    mesh?.upload(frame, index);
    if (width && height) draw();
    if (index === 0) canvas.classList.add('has-center-preview');
  });
  document.addEventListener('visibilitychange', sync);
  sync();
})();
