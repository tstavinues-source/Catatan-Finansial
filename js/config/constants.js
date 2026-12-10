/**
 * System Configuration & Constants
 * Menyimpan parameter tetap agar mudah dikelola dalam satu file.
 */

// Supabase (backend AuraFi sejak migrasi 10 Des 2026). Kunci anon bersifat
// publik dan aman ada di aplikasi: akses data dijaga Row Level Security
// Postgres per pemilik buku. Kunci service_role TIDAK pernah masuk aplikasi.
export const SUPABASE_CONFIG = {
    url: "https://lxblqpbsfspecititaki.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx4YmxxcGJzZnNwZWNpdGl0YWtpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4OTIxNjgsImV4cCI6MjExMjQ2ODE2OH0.Oq1Zg15M2VcPLaFpxhwM3xnzt8nh2jZvmjU0hfms6bM"
};

export const APP_CONFIG = {
    VERSION: '3.3.0',
    DEFAULT_CURRENCY: 'JPY',
    DEFAULT_THEME: 'midnight',
    THROTTLE_MS: 300,
    MAX_RETRY_AI: 3,
    CACHE_TTL_MS: 60000
};
