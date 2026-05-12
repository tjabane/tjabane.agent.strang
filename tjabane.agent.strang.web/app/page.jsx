import { Sparkles, Shapes, Sigma, Wand2 } from "lucide-react";
import MathStudio from "../components/MathStudio";

const prompts = [
  "Graph y = x^2 - 4 and explain the roots.",
  "Show y = sin(x) and explain amplitude and period.",
  "Plot the parametric circle x = cos(t), y = sin(t)."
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
          <span><Sparkles size={16} /> 2D Graphs</span>
        </div>
      </header>

      <section className="workspace">
        <aside className="lesson-rail" aria-label="Lesson focus">
          <div className="lesson-block active">
            <Wand2 size={18} />
            <div>
              <h2>Shape Lab</h2>
              <p>Type equations and turn them into animated 2D lessons.</p>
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
