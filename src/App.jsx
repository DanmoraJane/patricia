
import { useEffect, useRef } from "react";
import { Renderer, Program, Mesh, Triangle } from "ogl";
import "./App.css";

/* -------------------------------------------------------
   LIQUID MARBLE BACKGROUND
------------------------------------------------------- */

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
      uniform vec2 uMouseVelocity;
      uniform float uMouseStrength;

      in vec2 vUv;
      out vec4 fragColor;

      #define PI 3.14159265359

      mat2 rotate2D(float a) {
        float s = sin(a);
        float c = cos(a);
        return mat2(c, -s, s, c);
      }

      float hash(vec2 p) {
        return fract(
          sin(dot(p, vec2(127.1, 311.7))) * 43758.5453
        );
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);

        f = f * f * (3.0 - 2.0 * f);

        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));

        return mix(
          mix(a, b, f.x),
          mix(c, d, f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float value = 0.0;
        float amplitude = 0.5;

        mat2 rotation = rotate2D(0.45);

        for (int i = 0; i < 6; i++) {
          value += noise(p) * amplitude;
          p = rotation * p * 2.0;
          amplitude *= 0.5;
        }

        return value;
      }

      // Organic moving flow field.
      vec2 flowField(vec2 p, float t) {
        float a = fbm(
          p * 0.75 + vec2(t * 0.12, -t * 0.08)
        );

        float b = fbm(
          p * 0.75 + vec2(4.2, 8.3) -
          vec2(t * 0.09, t * 0.11)
        );

        return vec2(
          sin(a * 6.283 + b * 2.0),
          cos(b * 6.283 - a * 2.0)
        );
      }

      void main() {
        float t = uTime;

        vec2 aspect = vec2(
          uResolution.x / uResolution.y,
          1.0
        );

        vec2 uv = vUv;
        vec2 p = (uv - 0.5) * aspect;

        // Slower, more relaxed animation.
        float slowTime = t * 0.035;

        // Mouse position.
        vec2 mouse = (uMouse - 0.5) * aspect;
        vec2 mouseDelta = p - mouse;

        float mouseDistance = length(mouseDelta);
        float mouseInfluence = exp(-mouseDistance * 2.3);

        // Soft vortex around the cursor.
        float mouseTurn =
          mouseInfluence *
          uMouseStrength *
          1.15;

        vec2 mouseWarp =
          rotate2D(mouseTurn) * mouseDelta + mouse;

        // Gentle directional movement from the cursor.
        vec2 cursorFlow =
          uMouseVelocity *
          mouseInfluence *
          uMouseStrength *
          0.045;

        // Background always moves independently.
        vec2 baseFlow = flowField(p * 1.5, slowTime);

        vec2 position =
          mouseWarp +
          baseFlow * 0.10 +
          cursorFlow;

        // Smooth layered domain warping.
        vec2 q;

        q.x = fbm(
          position * 1.35 +
          vec2(slowTime * 0.6, 1.4)
        );

        q.y = fbm(
          position * 1.35 +
          vec2(5.2, 3.7) -
          slowTime * 0.45
        );

        vec2 r;

        r.x = fbm(
          position * 1.8 +
          q * 2.4 +
          vec2(1.7, 9.2)
        );

        r.y = fbm(
          position * 1.8 +
          q * 2.4 +
          vec2(8.3, 2.8)
        );

        vec2 finalPosition =
          position +
          r * 1.4;

        // Broader, softer marble ribbons.
        float marble = sin(
          finalPosition.x * 1.55 +
          finalPosition.y * 0.95 +
          r.x * 2.2 +
          r.y * 1.8
        );

        float secondary = sin(
          finalPosition.x * 0.95 -
          finalPosition.y * 1.25 +
          q.x * 2.8
        );

        float pattern =
          marble * 0.65 +
          secondary * 0.20 +
          (fbm(finalPosition * 1.4) - 0.5) * 0.45;

        // Soft color transitions.
float pink = smoothstep(-0.35, 0.65, pattern);
float blue = smoothstep(0.55, -0.25, pattern);
float lavender = smoothstep(0.0, 0.8, secondary);

vec3 cream = vec3(0.975, 0.953, 0.930);
vec3 blush = vec3(0.91, 0.70, 0.79);
vec3 powderBlue = vec3(0.66, 0.78, 0.91);
vec3 lavenderColor = vec3(0.78, 0.72, 0.86);

vec3 color = cream;

color = mix(color, blush, pink * 0.72);
color = mix(color, powderBlue, blue * 0.65);
color = mix(color, lavenderColor, lavender * 0.42);
        // Softer, less pronounced marble highlights.
        float veins = smoothstep(0.65, 0.95, marble);

        color = mix(
          color,
          color + vec3(0.012),
          veins * 0.25
        );

        // Subtle paper-like grain.
        float grain = hash(
          uv * uResolution + fract(t) * 100.0
        );

        color += (grain - 0.5) * 0.008;

        fragColor = vec4(color, 1.0);
      }
    `;

    try {
      renderer = new Renderer({
        canvas,
        alpha: false,
        antialias: true,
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
            value: [window.innerWidth, window.innerHeight],
          },
          uMouse: { value: [0.5, 0.5] },
          uMouseVelocity: { value: [0, 0] },
          uMouseStrength: { value: 0 },
        },
      });

      const mesh = new Mesh(gl, {
        geometry,
        program,
      });

      const pointer = {
        x: 0.5,
        y: 0.5,
        targetX: 0.5,
        targetY: 0.5,
        vx: 0,
        vy: 0,
        strength: 0,
        targetStrength: 0,
      };

      const onPointerMove = (event) => {
        const newX = event.clientX / window.innerWidth;
        const newY = 1 - event.clientY / window.innerHeight;

        pointer.vx = (newX - pointer.targetX) * 8;
        pointer.vy = (newY - pointer.targetY) * 8;

        pointer.targetX = newX;
        pointer.targetY = newY;
        pointer.targetStrength = 1;
      };

      const onPointerLeave = () => {
        pointer.targetStrength = 0;
      };

      const onResize = () => {
        renderer.setSize(
          window.innerWidth,
          window.innerHeight
        );

        program.uniforms.uResolution.value = [
          window.innerWidth,
          window.innerHeight,
        ];
      };

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerleave", onPointerLeave);
      window.addEventListener("resize", onResize);

      const startTime = performance.now();

      const render = () => {
        if (disposed) return;

        const elapsed =
          (performance.now() - startTime) * 0.001;

        // Slower, heavier cursor tracking.
        pointer.x +=
          (pointer.targetX - pointer.x) * 0.025;

        pointer.y +=
          (pointer.targetY - pointer.y) * 0.025;

        pointer.strength +=
          (pointer.targetStrength - pointer.strength) * 0.012;

        pointer.vx *= 0.94;
        pointer.vy *= 0.94;

        program.uniforms.uTime.value = elapsed;

        program.uniforms.uMouse.value = [
          pointer.x,
          pointer.y,
        ];

        program.uniforms.uMouseVelocity.value = [
          pointer.vx,
          pointer.vy,
        ];

        program.uniforms.uMouseStrength.value =
          pointer.strength;

        renderer.render({ scene: mesh });

        animationId = requestAnimationFrame(render);
      };

      onResize();
      render();

      return () => {
        disposed = true;
        cancelAnimationFrame(animationId);

        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerleave", onPointerLeave);
        window.removeEventListener("resize", onResize);
      };
    } catch (error) {
      console.error(
        "Liquid background initialization failed:",
        error
      );
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(animationId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="liquid-background"
    />
  );
}

/* -------------------------------------------------------
   SPRINGY UI SHUFFLE
------------------------------------------------------- */

function useHoverMixing(containerRef) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const movingElements = Array.from(
      container.querySelectorAll(
        ".photo-card h1, .photo-card h2, .photo-card h3, .photo-card .photo-wrapper, .navigation a"
      )
    );

    const items = movingElements.map((element, index) => {
      element.style.fontSize = "24px";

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

    let animationId;

    const onPointerMove = (event) => {
      const pointerX = event.clientX;
      const pointerY = event.clientY;

      const movementX = event.movementX || 0;
      const movementY = event.movementY || 0;

      const speed = Math.min(
        Math.hypot(movementX, movementY),
        45
      );

      const radius = 280;

      items.forEach((item) => {
        const rect = item.element.getBoundingClientRect();

        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const dx = centerX - pointerX;
        const dy = centerY - pointerY;

        const distance = Math.hypot(dx, dy);

        if (distance > radius) return;

        const falloff = Math.pow(
          1 - distance / radius,
          1.5
        );

        const directionX = dx / (distance || 1);
        const directionY = dy / (distance || 1);

        const velocityX = movementX / (speed || 1);
        const velocityY = movementY / (speed || 1);

        // Strong shuffle impulse.
        const impulse = speed * falloff * 0.12;

        item.vx +=
          directionX * impulse -
          velocityX * impulse * 0.65;

        item.vy +=
          directionY * impulse -
          velocityY * impulse * 0.65;

        const cross =
          directionX * velocityY -
          directionY * velocityX;

        const alternating =
          item.index % 2 === 0 ? 1 : -1;

        item.vr +=
          (cross * 1.2 + alternating * 0.35) *
          falloff *
          (speed * 0.018);
      });
    };

    const animate = () => {
      items.forEach((item) => {
        // Spring back with a bouncy feel.
        const stiffness = 0.014;
        const damping = 0.89;
        const rotationStiffness = 0.018;

        item.vx += -item.x * stiffness;
        item.vy += -item.y * stiffness;
        item.vr += -item.rotation * rotationStiffness;

        item.vx *= damping;
        item.vy *= damping;
        item.vr *= 0.88;

        item.x += item.vx;
        item.y += item.vy;
        item.rotation += item.vr;

        if (
          Math.abs(item.x) < 0.01 &&
          Math.abs(item.y) < 0.01 &&
          Math.abs(item.rotation) < 0.01 &&
          Math.abs(item.vx) < 0.01 &&
          Math.abs(item.vy) < 0.01
        ) {
          item.x = 0;
          item.y = 0;
          item.rotation = 0;
          item.vx = 0;
          item.vy = 0;
          item.vr = 0;
        }

        item.element.style.translate =
          `${item.x}px ${item.y}px`;

        item.element.style.rotate =
          `${item.rotation}deg`;
      });

      animationId = requestAnimationFrame(animate);
    };

    window.addEventListener("pointermove", onPointerMove);
    animate();

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("pointermove", onPointerMove);

      items.forEach((item) => {
        item.element.style.translate = "";
        item.element.style.rotate = "";
        item.element.style.fontSize = "";
      });
    };
  }, [containerRef]);
}

/* -------------------------------------------------------
   MAIN APP
------------------------------------------------------- */

function App() {
  const mainRef = useRef(null);

  useHoverMixing(mainRef);

  return (
    <main ref={mainRef} className="app">
      <LiquidBackground />

      <nav
        className="navigation"
        style={{ marginTop: "32px" }}
      >
        <a href="#about">ABOUT</a>
        <a href="#projects">PROJECTS</a>
        <a href="#contacts">CONTACTS</a>
      </nav>

      <section className="triangle-layout">
        <article className="photo-card card-left" id="about">
          <h3>MORE THAN DESIGN</h3>

          <div className="photo-wrapper">
            <img
              src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?w=1000&q=85"
              alt="Interior design"
            />
          </div>
        </article>

        <article className="photo-card card-top" id="projects">
          <h3>SYSTEM DESIGN</h3>

          <div className="photo-wrapper">
            <img
              src="https://images.unsplash.com/photo-1487958449943-2429e8be8625?w=1000&q=85"
              alt="Architecture and design"
            />
          </div>
        </article>

        <article className="photo-card card-right" id="contacts">
          <h3>MARKETING &amp; NUMBERS</h3>

          <div className="photo-wrapper">
            <img
              src="https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1000&q=85"
              alt="Digital analytics"
            />
          </div>
        </article>
      </section>
    </main>
  );
}

export default App;
