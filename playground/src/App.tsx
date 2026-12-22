import { useEffect, useState } from "react";
import { FormRegistryProvider } from "react-forminate";
import { demos } from "./demos";

const sources = import.meta.glob(["./demos/*.tsx", "./styling/*.tsx"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const readHash = () => window.location.hash.replace(/^#\/?/, "") || demos[0].id;

const KnownIssues = ({ issues }: { issues: string[] }) => (
  <div className="known-issues">
    <strong>Known issues on this page</strong>
    <ul>
      {issues.map((issue) => (
        <li key={issue}>{issue}</li>
      ))}
    </ul>
  </div>
);

const App = () => {
  const [activeId, setActiveId] = useState(readHash);

  useEffect(() => {
    const onHashChange = () => setActiveId(readHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const demo = demos.find((d) => d.id === activeId) ?? demos[0];
  const source = sources[`./${demo.sourceFile ?? `demos/${demo.id}`}.tsx`];

  return (
    <FormRegistryProvider>
      <div className="layout">
        <nav className="sidebar">
          <h1>
            React Forminate <span>playground</span>
          </h1>
          <ul>
            {demos.map((d) => (
              <li key={d.id}>
                <a
                  href={`#/${d.id}`}
                  className={d.id === demo.id ? "active" : undefined}
                >
                  {d.title}
                </a>
              </li>
            ))}
          </ul>
          <p className="mode">
            Library from <code>{import.meta.env.FORMINATE_MODE}</code>
          </p>
        </nav>
        <main className="content">
          <header>
            <h2>{demo.title}</h2>
            <p>{demo.summary}</p>
            {demo.covers.length > 0 && (
              <ul className="tags">
                {demo.covers.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
          </header>
          {demo.knownIssues && (
            <KnownIssues key={`${demo.id}-issues`} issues={demo.knownIssues} />
          )}
          {/* key remounts the demo so each one starts from a clean form */}
          <section key={demo.id}>{demo.render()}</section>
          {source && (
            <details className="source">
              <summary>Demo source</summary>
              <pre>{source}</pre>
            </details>
          )}
        </main>
      </div>
    </FormRegistryProvider>
  );
};

export default App;
