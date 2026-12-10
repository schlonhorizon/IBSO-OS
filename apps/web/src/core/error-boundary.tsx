import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorState } from "../ui";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Eigene Ersatzansicht statt der Standardmeldung; `reset` versucht das Rendern erneut. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unerwarteter Fehler in der Oberfläche:", error, info);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      if (this.props.fallback) {
        return this.props.fallback(this.state.error, this.handleReset);
      }
      return (
        <ErrorState
          title="Ansicht abgestürzt"
          message={
            this.state.error.message ||
            "Ein unerwarteter Fehler hat diese Ansicht unterbrochen."
          }
          onRetry={this.handleReset}
          retryLabel="Ansicht neu laden"
        />
      );
    }

    return this.props.children;
  }
}
