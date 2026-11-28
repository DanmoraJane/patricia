
import { useEffect, useRef } from "react";
import { Renderer, Program, Mesh, Triangle } from "ogl";
import "./App.css";

function LiquidBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    let renderer;
    let animationId;
    let disposed = false;

    const vertex = `
      attribute vec2 position;
      attribute vec2 uv;

      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `;

    const fragment = `
      precision highp float;

      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec2 uMouse;

      varying vec2 vUv;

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

      // Organic blob with a fixed shape.
      // Moving its center translates the whole element
      // without stretching or distorting it.

      float blob(vec2 p, vec2 center, float radius, float seed) {
        vec2 local = p - center;

        float organicEdge = fbm(local * 3.0 + seed);
        float distanceFromCenter =
          length(local) + (organicEdge - 0.5) * 0.10;

        return 1.0 - smoothstep(
          radius - 0.09,
          radius + 0.09,
          distanceFromCenter
        );
      }

      void main() {
        float t = uTime * 0.12;

        float aspect = uResolution.x / uResolution.y;

        vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

        // Subtle autonomous movement
        // Each element has its own slow movement.

        vec2 drift1 = vec2(
          sin(t * 0.7) * 0.06,
          cos(t * 0.5) * 0.05
        );

        vec2 drift2 = vec2(
          cos(t * 0.6) * 0.05,
          sin(t * 0.8) * 0.04
        );

        vec2 drift3 = vec2(
          sin(t * 0.5 + 2.0) * 0.06,
          cos(t * 0.6 + 1.0) * 0.05
        );

        // Mouse movement.
        // Different strengths create subtle depth/parallax.

        vec2 mouse = uMouse * vec2(0.22, 0.14);

        vec2 center1 = vec2(-0.45 * aspect, 0.18)
          + drift1 + mouse * 0.85;

        vec2 center2 = vec2(0.43 * aspect, 0.12)
          + drift2 + mouse * 1.0;

        vec2 center3 = vec2(-0.05 * aspect, -0.43)
          + drift3 + mouse * 0.65;

        vec2 center4 = vec2(0.50 * aspect, -0.48)
          + drift1 + mouse * 0.45;

        vec2 center5 = vec2(-0.55 * aspect, -0.50)
          + drift2 + mouse * 1.1;

        // Liquid shapes

        float blueBlob = blob(p, center1, 0.52, 1.0);
        float pinkBlob = blob(p, center2, 0.53, 2.0);
        float lavenderBlob = blob(p, center3, 0.57, 3.0);
        float pinkBlob2 = blob(p, center4, 0.48, 4.0);
        float blueBlob2 = blob(p, center5, 0.50, 5.0);

        // Color palette

        vec3 cream = vec3(0.97, 0.96, 0.95);
        vec3 blue = vec3(0.60, 0.76, 0.94);
        vec3 pink = vec3(0.95, 0.68, 0.80);
        vec3 lavender = vec3(0.76, 0.70, 0.91);
        vec3 softBlue = vec3(0.72, 0.83, 0.96);

        vec3 color = cream;

        color = mix(color, blue, blueBlob * 0.85);
        color = mix(color, pink, pinkBlob * 0.85);
        color = mix(color, lavender, lavenderBlob * 0.85);
        color = mix(color, pink, pinkBlob2 * 0.65);
        color = mix(color, softBlue, blueBlob2 * 0.7);

        gl_FragColor = vec4(color, 1.0);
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
          uMouse: {
            value: new Float32Array([0, 0]),
          },
        },
      });

      const mesh = new Mesh(gl, {
        geometry,
        program,
      });

      // Mouse state

      const mouse = {
        x: 0,
        y: 0,
      };

      const targetMouse = {
        x: 0,
        y: 0,
      };

      let lastMouseMove = 0;

      const handleMouseMove = (event) => {
        targetMouse.x =
          (event.clientX / window.innerWidth) * 2 - 1;

        targetMouse.y =
          1 - (event.clientY / window.innerHeight) * 2;

        lastMouseMove = performance.now();
      };

      const handleResize = () => {
        if (disposed) return;

        renderer.setSize(
          window.innerWidth,
          window.innerHeight
        );

        program.uniforms.uResolution.value = new Float32Array([
          window.innerWidth,
          window.innerHeight,
        ]);
      };

      window.addEventListener("pointermove", handleMouseMove);
      window.addEventListener("resize", handleResize);

      handleResize();

      // Animation loop

      const start = performance.now();

      const render = (now) => {
        if (disposed) return;

        const time = (now - start) * 0.001;

        // Return to original positions after mouse stops.
        // Lower values create slower, softer movement.

        if (now - lastMouseMove > 120) {
          targetMouse.x = 0;
          targetMouse.y = 0;
        }

        const easing = 0.025;

        mouse.x += (targetMouse.x - mouse.x) * easing;
        mouse.y += (targetMouse.y - mouse.y) * easing;

        program.uniforms.uTime.value = time;

        program.uniforms.uMouse.value.set([
          mouse.x,
          mouse.y,
        ]);

        renderer.render({
          scene: mesh,
        });

        animationId = requestAnimationFrame(render);
      };

      animationId = requestAnimationFrame(render);

    } catch (error) {
      console.error("Liquid shader initialization failed:", error);
    }

    return () => {
      disposed = true;

      cancelAnimationFrame(animationId);

      window.removeEventListener("pointermove", handleMouseMove);
      window.removeEventListener("resize", handleResize);

      if (renderer) {
        renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="liquid-background"
    />
  );
}

// ==============================
// PHOTO CARDS
// ==============================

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

// ==============================
// MAIN APP
// ==============================

function App() {
  return (
    <main className="landing-page">

      <LiquidBackground />

      <nav className="navigation">
        <a href="#about">ABOUT</a>
        <a href="#projects">PROJECTS</a>
        <a href="#contacts">CONTACTS</a>
      </nav>

      <section className="triangle-layout">

        {cards.map((card) => (
          <article
            className={`photo-card ${card.className}`}
            key={card.title}
          >
            <h2>{card.title}</h2>

            <div className="photo-wrapper">
              <img
                src={card.image}
                alt={card.title}
              />
            </div>
          </article>
        ))}

      </section>

    </main>
  );
}

export default App;
