"use client";

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the whole document, so
 * it can't rely on globals.css or the theme: inline styles only.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#0F1B2D",
          color: "#EEF1F5",
        }}
      >
        <title>Something went wrong · Tillset</title>
        <main style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Tillset is having trouble</h1>
          <p style={{ margin: "0 0 20px", color: "#94A0B2" }}>Something went wrong loading the page. Try again in a moment.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              background: "#2DD4BF",
              color: "#0F1B2D",
              border: 0,
              borderRadius: 8,
              padding: "10px 16px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
