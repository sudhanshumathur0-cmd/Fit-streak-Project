// ===== CLOUDINARY UPLOAD HELPER =====
// Unsigned upload — no API key needed on frontend

const CLOUDINARY_CLOUD_NAME  = 'dxpvr5kdb';
const CLOUDINARY_UPLOAD_PRESET = 'fitstreak-unsigned';
const CLOUDINARY_UPLOAD_URL  = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/upload`;

/**
 * Upload a file to Cloudinary.
 * @param {File}   file        - The file to upload
 * @param {string} folder      - Cloudinary folder e.g. 'posts', 'proofs', 'profilePhotos'
 * @param {Function} onProgress - Optional callback(percent)
 * @returns {Promise<string>}  - Secure URL of uploaded file
 */
export async function uploadToCloudinary(file, folder = 'uploads', onProgress = null) {
    const formData = new FormData();
    formData.append('file',           file);
    formData.append('upload_preset',  CLOUDINARY_UPLOAD_PRESET);
    formData.append('folder',         `fitstreak/${folder}`);

    // Use XMLHttpRequest so we can track upload progress
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', CLOUDINARY_UPLOAD_URL);

        if (onProgress) {
            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable) {
                    const pct = Math.round((e.loaded / e.total) * 100);
                    onProgress(pct);
                }
            });
        }

        xhr.onload = () => {
            if (xhr.status === 200) {
                const data = JSON.parse(xhr.responseText);
                resolve(data.secure_url);
            } else {
                reject(new Error('Cloudinary upload failed: ' + xhr.responseText));
            }
        };

        xhr.onerror = () => reject(new Error('Network error during upload'));
        xhr.send(formData);
    });
}
