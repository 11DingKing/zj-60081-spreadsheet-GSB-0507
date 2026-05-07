import { defineStore } from 'pinia';
import { ref } from 'vue';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration: number;
}

export const useToastStore = defineStore('toast', () => {
  const toasts = ref<Toast[]>([]);

  function showToast(message: string, type: ToastType = 'info', duration: number = 3000): string {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const toast: Toast = {
      id,
      message,
      type,
      duration
    };
    
    toasts.value.push(toast);
    
    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
    
    return id;
  }

  function removeToast(id: string) {
    const index = toasts.value.findIndex(t => t.id === id);
    if (index > -1) {
      toasts.value.splice(index, 1);
    }
  }

  function success(message: string, duration: number = 3000): string {
    return showToast(message, 'success', duration);
  }

  function error(message: string, duration: number = 5000): string {
    return showToast(message, 'error', duration);
  }

  function warning(message: string, duration: number = 4000): string {
    return showToast(message, 'warning', duration);
  }

  function info(message: string, duration: number = 3000): string {
    return showToast(message, 'info', duration);
  }

  return {
    toasts,
    showToast,
    removeToast,
    success,
    error,
    warning,
    info
  };
});
