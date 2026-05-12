import { Sparkles, Shapes, Sigma, Wand2 } from "lucide-react";
import MathStudio from "../components/MathStudio";

const prompts = [
  "plot torus color #f05d23 at 0 0 0 scale 1.4",
  "plot sphere color #2fb344 at -1 0 0 scale 1.2",
  "plot cone color #7c3aed at 1 0 0 scale 1.1"
];

export default function Home() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">
          <Sigma size={24} />
        </div>
        <div>
          <p className="eyebrow">Tjabane Lab</p>
          <h1>Math Studio</h1>
        </div>
        <div className="topbar-actions" aria-label="Learning modes">
          <span><Shapes size={16} /> Geometry</span>
          <span><Sparkles size={16} /> 3D Thinking</span>
        </div>
      </header>

      <section className="workspace">
        <aside className="lesson-rail" aria-label="Lesson focus">
          <div className="lesson-block active">
            <Wand2 size={18} />
            <div>
              <h2>Shape Lab</h2>
              <p>Explore solids, color, position, and scale.</p>
            </div>
          </div>
          <div className="prompt-stack" aria-label="Starter prompts">
            {prompts.map((prompt) => (
              <code key={prompt}>{prompt}</code>
            ))}
          </div>
        </aside>

        <MathStudio />
      </section>
    </main>
  );
}
