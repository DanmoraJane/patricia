
import { useEffect, useRef } from "react";
import { Renderer, Program, Mesh, Triangle } from "ogl";
import "./App.css";

// ======================================
// LIQUID BACKGROUND
// ======================================

function LiquidBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer;
    let animationId;
    let disposed = false;

    const vertex = `#version 300 es
      in vec2 position;
      in vec2 uv;

      out vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `;

    const fragment = `#version 300 es
      precision highp float;

      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      uniform vec2 uPointer;
      uniform vec2 uVelocity;
      uniform float uEnergy;

      in vec2 vUv;
      out vec4 fragColor;

      float random(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);

        return mix(
          mix(random(i), random(i + vec2(1.0, 0.0)), f.x),
          mix(random(i + vec2(0.0, 1.0)), random(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float value = 0.0;
        float amplitude = 0.5;

        for (int i = 0; i < 5; i++) {
          value += noise(p) * amplitude;
          p *= 2.0;
          amplitude *= 0.5;
        }

        return value;
      }

      float liquidBlob(vec2 p, vec2 center, float radius, float seed) {
        vec2 local = p - center;
        float edgeNoise = fbm(local * 3.0 + seed);

        float distanceFromCenter =
          length(local) + (edgeNoise - 0.5) * 0.09;

        return 1.0 - smoothstep(
          radius - 0.10,
          radius + 0.10,
          distanceFromCenter
        );
      }

      void main() {
        float t = uTime * 0.12;
        float aspect = uResolution.x / uResolution.y;

        vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

        // Mouse position in shader coordinates.
        vec2 pointerPosition =
          (uPointer - 0.5) * vec2(aspect, 1.0);

        vec2 fromPointer = p - pointerPosition;
        float pointerDistance = length(fromPointer);

        vec2 direction = normalize(fromPointer + vec2(0.0001));

        // Liquid waves created by mouse movement.
        float wave = sin(
          pointerDistance * 19.0 - uTime * 5.0
        );

        float waveFalloff = exp(-pointerDistance * 3.8);

        float ripple =
          wave * waveFalloff * uEnergy;

        // Movement direction creates an additional flowing wake.
        float directionalWake =
          dot(direction, normalize(uVelocity + vec2(0.0001)))
          * exp(-pointerDistance * 2.5)
          * length(uVelocity)
          * uEnergy;

        p += direction * ripple * 0.035;
        p += direction * directionalWake * 0.018;

        // Independent, slow floating movement.
        vec2 drift1 = vec2(
          sin(t * 0.8) * 0.12,
          cos(t * 0.6) * 0.10
        );

        vec2 drift2 = vec2(
          cos(t * 0.65) * 0.12,
          sin(t * 0.9) * 0.10
        );

        vec2 drift3 = vec2(
          sin(t * 0.55 + 2.0) * 0.13,
          cos(t * 0.7 + 1.0) * 0.10
        );

        vec2 drift4 = vec2(
          cos(t * 0.75 + 3.0) * 0.10,
          sin(t * 0.5 + 2.0) * 0.12
        );

        // Mouse parallax.
        vec2 mouse = uMouse * vec2(0.35, 0.24);

        vec2 center1 = vec2(-0.45 * aspect, 0.20)
          + drift1 + mouse * 0.75;

        vec2 center2 = vec2(0.40 * aspect, 0.15)
          + drift2 + mouse * 1.10;

        vec2 center3 = vec2(-0.05 * aspect, -0.40)
          + drift3 + mouse * 0.50;

        vec2 center4 = vec2(0.48 * aspect, -0.48)
          + drift4 + mouse * 1.35;

        vec2 center5 = vec2(-0.55 * aspect, -0.50)
          + drift2 + mouse * 0.90;

        // Liquid color pools.
        float blue1 = liquidBlob(p, center1, 0.72, 1.0);
        float pink1 = liquidBlob(p, center2, 0.68, 2.0);
        float lavender1 = liquidBlob(p, center3, 0.72, 3.0);
        float pink2 = liquidBlob(p, center4, 0.65, 4.0);
        float blue2 = liquidBlob(p, center5, 0.70, 5.0);

        // Original pastel palette.
        vec3 cream = vec3(0.97, 0.96, 0.95);
        vec3 blue = vec3(0.48, 0.68, 0.91);
        vec3 pink = vec3(0.94, 0.55, 0.72);
        vec3 lavender = vec3(0.70, 0.62, 0.87);
        vec3 lightBlue = vec3(0.70, 0.82, 0.96);

        vec3 color = cream;

        color = mix(color, blue, blue1 * 0.90);
        color = mix(color, pink, pink1 * 0.90);
        color = mix(color, lavender, lavender1 * 0.90);
        color = mix(color, pink, pink2 * 0.75);
        color = mix(color, lightBlue, blue2 * 0.85);

        float blend = fbm(p * 2.0 + t * 0.3);

        color = mix(
          color,
          lavender,
          smoothstep(0.65, 0.95, blend) * 0.22
        );

        fragColor = vec4(color, 1.0);
      }
    `;

    try {
      renderer = new Renderer({
        canvas,
        alpha: false,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      });

      const gl = renderer.gl;
      const geometry = new Triangle(gl);

      const program = new Program(gl, {
        vertex,
        fragment,
        uniforms: {
          uTime: { value: 0 },
          uResolution: {
            value: new Float32Array([
              window.innerWidth,
              window.innerHeight,
            ]),
          },
          uMouse: { value: new Float32Array([0, 0]) },
          uPointer: { value: new Float32Array([0.5, 0.5]) },
          uVelocity: { value: new Float32Array([0, 0]) },
          uEnergy: { value: 0 },
        },
      });

      const mesh = new Mesh(gl, { geometry, program });

      const mouse = { x: 0, y: 0 };
      const targetMouse = { x: 0, y: 0 };

      const pointer = { x: 0.5, y: 0.5 };
      const velocity = { x: 0, y: 0 };

      let energy = 0;
      let lastMouseMove = 0;
      let previousPointer = null;

      const handleMouseMove = (event) => {
        if (event.pointerType !== "mouse") return;

        const now = performance.now();

        const x = event.clientX / window.innerWidth;
        const y = 1 - event.clientY / window.innerHeight;

        if (previousPointer) {
          const dt = Math.max(now - previousPointer.time, 1);

          velocity.x = ((x - previousPointer.x) / dt) * 16;
          velocity.y = ((y - previousPointer.y) / dt) * 16;
        }

        previousPointer = { x, y, time: now };

        pointer.x = x;
        pointer.y = y;

        targetMouse.x = x * 2 - 1;
        targetMouse.y = y * 2 - 1;

        energy = Math.min(1, energy + 0.45);
        lastMouseMove = now;
      };

      const handleResize = () => {
        if (disposed) return;

        renderer.setSize(
          window.innerWidth,
          window.innerHeight
        );

        program.uniforms.uResolution.value.set([
          window.innerWidth,
          window.innerHeight,
        ]);
      };

      window.addEventListener("pointermove", handleMouseMove);
      window.addEventListener("resize", handleResize);

      handleResize();

      const start = performance.now();

      const render = (now) => {
        if (disposed || gl.isContextLost()) return;

        const time = (now - start) * 0.001;

        if (now - lastMouseMove > 100) {
          targetMouse.x *= 0.97;
          targetMouse.y *= 0.97;
        }

        mouse.x += (targetMouse.x - mouse.x) * 0.025;
        mouse.y += (targetMouse.y - mouse.y) * 0.025;

        // Liquid energy slowly fades after the mouse stops.
        energy *= 0.975;

        velocity.x *= 0.90;
        velocity.y *= 0.90;

        program.uniforms.uTime.value = time;

        program.uniforms.uMouse.value.set([
          mouse.x,
          mouse.y,
        ]);

        program.uniforms.uPointer.value.set([
          pointer.x,
          pointer.y,
        ]);

        program.uniforms.uVelocity.value.set([
          velocity.x,
          velocity.y,
        ]);

        program.uniforms.uEnergy.value = energy;

        renderer.render({ scene: mesh });

        animationId = requestAnimationFrame(render);
      };

      animationId = requestAnimationFrame(render);

      canvas._liquidCleanup = () => {
        window.removeEventListener("pointermove", handleMouseMove);
        window.removeEventListener("resize", handleResize);
      };

    } catch (error) {
      console.error("Liquid shader initialization failed:", error);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(animationId);

      if (canvas._liquidCleanup) {
        canvas._liquidCleanup();
        delete canvas._liquidCleanup;
      }
    };
  }, []);

  return <canvas ref={canvasRef} className="liquid-background" />;
}

// ======================================
// PHOTO CARDS
// ======================================

const cards = [
  {
    title: "MORE THAN DESIGN",
    image:
      "https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?w=1000&q=85",
    className: "card-left",
  },
  {
    title: "SYSTEM DESIGN",
    image:
      "https://images.unsplash.com/photo-1487958449943-2429e8be8625?w=1000&q=85",
    className: "card-top",
  },
  {
    title: "MARKETING & NUMBERS",
    image:
      "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1000&q=85",
    className: "card-right",
  },
];

// ======================================
// HOVER MIXING PHYSICS
// ======================================

function useHoverMixing(containerRef) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let animationId;
    let disposed = false;

    const elements = Array.from(
      container.querySelectorAll(
        ".photo-card h2, .photo-card .photo-wrapper"
      )
    ).map((element, index) => {
      element.style.willChange = "translate, rotate";
      element.style.transformOrigin = "center center";

      return {
        element,
        index,

        x: 0,
        y: 0,
        rotation: 0,

        vx: 0,
        vy: 0,
        vr: 0,
      };
    });

    const pointer = {
      x: -1000,
      y: -1000,
      previousX: -1000,
      previousY: -1000,
      time: 0,
      active: false,
    };

    const handlePointerMove = (event) => {
      if (event.pointerType !== "mouse") return;

      const now = performance.now();

      const dx = event.clientX - pointer.previousX;
      const dy = event.clientY - pointer.previousY;

      const dt = Math.max(now - pointer.time, 1);

      // Mouse speed in pixels per millisecond.
      const speed = Math.min(
        Math.hypot(dx, dy) / dt,
        2.5
      );

      const moveLength = Math.hypot(dx, dy) || 1;

      const moveX = dx / moveLength;
      const moveY = dy / moveLength;

      pointer.x = event.clientX;
      pointer.y = event.clientY;

      pointer.previousX = event.clientX;
      pointer.previousY = event.clientY;
      pointer.time = now;
      pointer.active = true;

      // Each heading and image receives its own impulse.
      elements.forEach((item) => {
        const rect = item.element.getBoundingClientRect();

        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const awayX = centerX - event.clientX;
        const awayY = centerY - event.clientY;

        const distance = Math.hypot(awayX, awayY);

        const interactionRadius = 550;

        if (distance > interactionRadius) return;

        const falloff = Math.pow(
          1 - distance / interactionRadius,
          1.7
        );

        const directionX = awayX / (distance || 1);
        const directionY = awayY / (distance || 1);

        // A combination of repulsion and sideways shuffling.
        const pushX =
          directionX * 0.85 - moveY * 0.65;

        const pushY =
          directionY * 0.85 + moveX * 0.65;

        const impulse = speed * falloff * 3.2;

        item.vx += pushX * impulse;
        item.vy += pushY * impulse;

        // Different elements rotate in slightly different ways.
        const cross =
          directionX * moveY - directionY * moveX;

        const alternating = item.index % 2 === 0 ? 1 : -1;

        item.vr += (
          cross * 0.65 + alternating * 0.12
        ) * speed * falloff * 2.0;
      });
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      pointer.previousX = -1000;
      pointer.previousY = -1000;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("blur", handlePointerLeave);

    document.addEventListener("mouseleave", handlePointerLeave);

    // Spring simulation.
    const animate = () => {
      if (disposed) return;

      elements.forEach((item) => {
        // Spring pulls each element towards its original position.
        const stiffness = 0.018;
        const damping = 0.84;

        item.vx += -item.x * stiffness;
        item.vy += -item.y * stiffness;
        item.vr += -item.rotation * 0.022;

        item.vx *= damping;
        item.vy *= damping;
        item.vr *= 0.82;

        item.x += item.vx;
        item.y += item.vy;
        item.rotation += item.vr;

        // Tiny movements are snapped to zero to prevent jitter.
        if (
          Math.abs(item.x) < 0.01 &&
          Math.abs(item.vx) < 0.01
        ) {
          item.x = 0;
          item.vx = 0;
        }

        if (
          Math.abs(item.y) < 0.01 &&
          Math.abs(item.vy) < 0.01
        ) {
          item.y = 0;
          item.vy = 0;
        }

        if (
          Math.abs(item.rotation) < 0.01 &&
          Math.abs(item.vr) < 0.01
        ) {
          item.rotation = 0;
          item.vr = 0;
        }

        item.element.style.translate =
          `${item.x.toFixed(2)}px ${item.y.toFixed(2)}px`;

        item.element.style.rotate =
          `${item.rotation.toFixed(2)}deg`;
      });

      animationId = requestAnimationFrame(animate);
    };

    animationId = requestAnimationFrame(animate);

    return () => {
      disposed = true;

      cancelAnimationFrame(animationId);

      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("blur", handlePointerLeave);

      document.removeEventListener("mouseleave", handlePointerLeave);
    };
  }, [containerRef]);
}

// ======================================
// MAIN APP
// ======================================

function App() {
  const layoutRef = useRef(null);

  useHoverMixing(layoutRef);

  return (
    <main className="landing-page">
      <LiquidBackground />

      <nav className="navigation">
        <a href="#about">ABOUT</a>
        <a href="#projects">PROJECTS</a>
        <a href="#contacts">CONTACTS</a>
      </nav>

      <section className="triangle-layout" ref={layoutRef}>
        {cards.map((card) => (
          <article
            className={`photo-card ${card.className}`}
            key={card.title}
          >
            <h2>{card.title}</h2>

            <div className="photo-wrapper">
              <img src={card.image} alt={card.title} />
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}

export default App;
