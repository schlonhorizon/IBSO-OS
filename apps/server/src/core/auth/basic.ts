export interface BrowserCredentials {
  username: string;
  password: string;
}

export function readBrowserCredentials(
  env: NodeJS.ProcessEnv,
): BrowserCredentials | undefined {
  const { BASIC_AUTH_USER: username, BASIC_AUTH_PASSWORD: password } = env;
  if (username && password) return { username, password };

  if (env.NODE_ENV === "production") {
    throw new Error(
      "BASIC_AUTH_USER und BASIC_AUTH_PASSWORD müssen in Produktion beide gesetzt sein.",
    );
  }
  if (username || password) {
    console.warn(
      "Warnung: BASIC_AUTH_USER und BASIC_AUTH_PASSWORD müssen beide gesetzt sein. Der Browser-Passwortschutz ist deaktiviert.",
    );
  }
}
