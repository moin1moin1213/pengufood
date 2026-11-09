export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission !== 'denied') {
    const result = await Notification.requestPermission();
    return result === 'granted';
  }
  return false;
}

export function showBrowserNotification(title: string, options?: NotificationOptions): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        icon: '/favicon.ico',
        ...options,
      });
    } catch (e) {
      console.warn('Browser notification trigger failed:', e);
    }
  }
}

export function getOrderStatusNotificationContent(status: string, orderCode: string): { title: string; body: string } {
  switch (status) {
    case 'confirmed':
      return {
        title: `অর্ডার নিশ্চিত হয়েছে! (#${orderCode})`,
        body: 'আপনার অর্ডারটি রেস্তোরাঁ কর্তৃক সফলভাবে গ্রহণ করা হয়েছে।',
      };
    case 'preparing':
      return {
        title: `খাবার প্রস্তুত হচ্ছে! (#${orderCode})`,
        body: 'রেস্তোরাঁ আপনার খাবারটি সুস্বাদুভাবে তৈরি করছে।',
      };
    case 'out_for_delivery':
      return {
        title: `ডেলিভারির পথে! (#${orderCode})`,
        body: 'রাইডার আপনার খাবার নিয়ে গন্তব্যের দিকে রওনা দিয়েছেন। প্রস্তুত থাকুন!',
      };
    case 'delivered':
      return {
        title: `অর্ডার সফলভাবে ডেলিভারি হয়েছে! (#${orderCode})`,
        body: 'আপনার অর্ডারটি সফলভাবে পৌঁছে দেওয়া হয়েছে। আমাদের সাথে থাকার জন্য ধন্যবাদ!',
      };
    case 'cancelled':
      return {
        title: `অর্ডার বাতিল হয়েছে (#${orderCode})`,
        body: 'দুঃখিত, আপনার অর্ডারটি বাতিল করা হয়েছে।',
      };
    default:
      return {
        title: `অর্ডার স্ট্যাটাস আপডেট (#${orderCode})`,
        body: `আপনার অর্ডারটির বর্তমান স্ট্যাটাস: ${status}`,
      };
  }
}
