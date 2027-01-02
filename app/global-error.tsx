'use client';

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm text-center">
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            Application Error
          </h1>
          <p className="text-sm text-slate-600 mb-4">
            A critical server or layout error occurred. The incident has been logged.
          </p>
          {error.digest && (
            <p className="text-xs font-mono text-slate-400 mb-4">
              Digest: {error.digest}
            </p>
          )}
          <button
            onClick={() => reset()}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
