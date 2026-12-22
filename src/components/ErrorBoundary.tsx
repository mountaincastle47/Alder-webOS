import React from "react";
import { detectDefaultAppLang, formatMessage } from "../services/i18n";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      const lang = detectDefaultAppLang();
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "var(--bg)",
            color: "var(--text)",
            padding: 32,
            textAlign: "center",
          }}
        >
          <h1 style={{ fontFamily: "var(--font-serif)", fontSize: 38, margin: "0 0 10px" }}>
            {formatMessage(lang, "common.error_title")}
          </h1>
          <p style={{ color: "var(--text-muted)", maxWidth: 520, margin: "0 0 22px", fontSize: 14 }}>
            {this.state.error.message || formatMessage(lang, "common.error_unexpected")}
          </p>
          <button
            className="btn-primary"
            onClick={() => {
              this.setState({ error: null });
              window.location.reload();
            }}
          >
            {formatMessage(lang, "common.reload")}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
