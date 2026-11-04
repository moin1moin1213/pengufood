import { Camera, CheckCircle2, Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { isSupabaseConnected, uploadImageToSupabase } from '../../services/supabase';

interface DirectImageUploadProps {
  value: string;
  onChange: (imageDataOrUrl: string) => void;
  label?: string;
  required?: boolean;
}

/**
 * Compresses and resizes an uploaded image file client-side using HTML5 Canvas
 * so it can be stored directly in the database or uploaded to a server/Supabase
 * without requiring any external image URL link.
 */
async function compressImageFile(file: File, maxDimension = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        // Prefer webp or jpeg for compact size
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedDataUrl);
      };
      img.onerror = () => reject(new Error('Failed to load image for compression'));
      img.src = event.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export const DirectImageUpload: React.FC<DirectImageUploadProps> = ({
  value,
  onChange,
  label = 'ছবি আপলোড করুন / Upload Photo',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [fileName, setFileName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileSelect = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg(null);

    if (!file.type.startsWith('image/')) {
      setErrorMsg('অনুগ্রহ করে একটি বৈধ ছবি (JPG, PNG, WEBP) সিলেক্ট করুন।');
      return;
    }

    setIsUploading(true);
    setFileName(file.name);

    try {
      // 1. Compress image for fast performance & direct database/server storage
      const compressedDataUrl = await compressImageFile(file);

      // 2. If Supabase Storage bucket is available, try uploading; otherwise use direct compressed image
      if (isSupabaseConnected()) {
        const uploaded = await uploadImageToSupabase(file);
        if (uploaded.success && uploaded.url) {
          onChange(uploaded.url);
          setIsUploading(false);
          return;
        }
      }

      // Direct upload data (works immediately on any hosting server & database)
      onChange(compressedDataUrl);
    } catch {
      setErrorMsg('ছবিটি প্রসেস করতে সমস্যা হয়েছে, আবার চেষ্টা করুন।');
    } finally {
      setIsUploading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    handleFileSelect(file);
    // Reset input value so the same file can be re-selected if needed
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFileSelect(file);
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-slate-700">{label}</label>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleInputChange}
        className="hidden"
      />

      {value ? (
        <div className="relative rounded-2xl border-2 border-orange-200 bg-orange-50/40 p-3 flex items-center gap-4">
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-white border border-slate-200 shrink-0 shadow-xs">
            <img
              src={value}
              alt="Uploaded preview"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span className="truncate">
                {fileName ? `আপলোড সম্পন্ন: ${fileName}` : 'ছবি যুক্ত করা হয়েছে'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              গ্যালারি বা ডিভাইস থেকে সরাসরি ছবি পরিবর্তন করতে নিচের বাটনে চাপুন।
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>ছবি পরিবর্তন করুন / Change Photo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setFileName('');
                }}
                disabled={isUploading}
                className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>মুছে ফেলুন</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onClick={() => !isUploading && fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-6 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 ${
            isDragging
              ? 'border-[#FF6B1A] bg-orange-50/80'
              : 'border-slate-300 bg-slate-50/70 hover:border-[#FF6B1A] hover:bg-orange-50/30'
          }`}
        >
          {isUploading ? (
            <>
              <Loader2 className="w-8 h-8 text-[#FF6B1A] animate-spin" />
              <span className="text-xs font-bold text-slate-700">
                ছবি প্রসেস ও আপলোড হচ্ছে...
              </span>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-2xl bg-orange-100/80 text-[#FF6B1A] flex items-center justify-center shadow-2xs">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-slate-800">
                  গ্যালারি বা ফাইল থেকে সরাসরি ছবি আপলোড করুন
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ক্লিক করুন অথবা ছবি টেনে এখানে ছাড়ুন (JPG, PNG, WEBP)
                </p>
              </div>
              <span className="mt-1 px-3.5 py-1.5 rounded-xl bg-[#202124] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs">
                <ImageIcon className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>ফাইল সিলেক্ট করুন / Choose Image</span>
              </span>
            </>
          )}
        </div>
      )}

      {errorMsg && (
        <p className="text-xs font-semibold text-red-600">{errorMsg}</p>
      )}
    </div>
  );
};
