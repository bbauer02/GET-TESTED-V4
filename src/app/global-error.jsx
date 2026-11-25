'use client';

import { useEffect } from 'react';

// ----------------------------------------------------------------------

// Erreur dans la mise en page racine : ni thème, ni traductions disponibles (styles en ligne)
export default function GlobalError({ error, retry, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
          color: '#1C252E',
          background: '#FFFFFF',
        }}
      >
        <title>Erreur · GetTested</title>
        <main style={{ maxWidth: 480, padding: 24, textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, marginBottom: 16 }}>Une erreur est survenue</h1>
          <p style={{ color: '#637381', lineHeight: 1.6, marginBottom: 32 }}>
            L&apos;application n&apos;a pas pu s&apos;afficher. Réessayez ; si le problème persiste,
            revenez plus tard.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => (retry ?? reset)?.()}
              style={{
                padding: '11px 22px',
                border: 0,
                borderRadius: 8,
                fontSize: 15,
                fontWeight: 700,
                color: '#FFFFFF',
                background: '#1C252E',
                cursor: 'pointer',
              }}
            >
              Réessayer
            </button>
            {/* Rechargement complet : la mise en page racine est en erreur */}
            <a
              href="/"
              style={{
                padding: '10px 22px',
                borderRadius: 8,
                fontSize: 15,
                fontWeight: 700,
                color: '#1C252E',
                border: '1px solid #DFE3E8',
                textDecoration: 'none',
              }}
            >
              Retour à l&apos;accueil
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
