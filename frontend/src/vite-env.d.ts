/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_BRAND_NAME?: string
  readonly VITE_BRAND_COMPANY?: string
  readonly VITE_BRAND_PARTNER?: string
  readonly VITE_BRAND_MATRICULE?: string
  readonly VITE_BRAND_LOGO?: string
  readonly VITE_BRAND_COLOR?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
