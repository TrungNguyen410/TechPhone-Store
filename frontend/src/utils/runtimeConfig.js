import { normalizeDeploymentTarget, normalizePublicUrl } from './deploymentConfig';

export const createRuntimeConfig = (env = {}) => {
  const useMock = env.VITE_USE_MOCK === 'true';
  const production = Boolean(env.PROD);
  const deploymentTarget = normalizeDeploymentTarget(env, production);
  const normalizationOptions = { production, deploymentTarget };
  const apiUrl = normalizePublicUrl(
    'VITE_API_URL',
    env.VITE_API_URL,
    {
      ...normalizationOptions,
      fallback: production ? '' : 'http://localhost:5000/api',
    },
  );
  const siteUrl = normalizePublicUrl(
    'VITE_SITE_URL',
    env.VITE_SITE_URL,
    {
      ...normalizationOptions,
      fallback: production ? '' : 'http://localhost:5173',
      originOnly: true,
    },
  );

  if (production && !useMock && !apiUrl) {
    throw new Error('VITE_API_URL is required when VITE_USE_MOCK is false in production');
  }
  if (production && !siteUrl) {
    throw new Error('VITE_SITE_URL is required in production');
  }

  return {
    useMock,
    deploymentTarget,
    apiUrl,
    siteUrl,
    // Mặc định bật tải ảnh từ máy lên backend; đặt VITE_SERVER_UPLOAD=false khi backend không có ổ đĩa bền vững.
    serverUpload: env.VITE_SERVER_UPLOAD !== 'false',
    cloudinary: {
      cloudName: env.VITE_CLOUDINARY_CLOUD_NAME || '',
      uploadPreset: env.VITE_CLOUDINARY_UPLOAD_PRESET || '',
    },
    // Cấu hình web app Firebase (đăng nhập Google/Facebook). Đây là giá trị công khai, không phải bí mật.
    firebase: {
      apiKey: String(env.VITE_FIREBASE_API_KEY || '').trim(),
      authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
      projectId: String(env.VITE_FIREBASE_PROJECT_ID || '').trim(),
      appId: String(env.VITE_FIREBASE_APP_ID || '').trim(),
    },
  };
};

export const runtimeConfig = createRuntimeConfig(import.meta.env);
