<template>
  <div class="toast-container">
    <transition-group name="toast">
      <div
        v-for="toast in toastStore.toasts"
        :key="toast.id"
        :class="['toast', `toast-${toast.type}`]"
      >
        <span class="toast-icon">{{ getToastIcon(toast.type) }}</span>
        <span class="toast-message">{{ toast.message }}</span>
        <button class="toast-close" @click="toastStore.removeToast(toast.id)">
          &times;
        </button>
      </div>
    </transition-group>
  </div>
</template>

<script setup lang="ts">
import { useToastStore } from '@/stores/toastStore';
import type { ToastType } from '@/stores/toastStore';

const toastStore = useToastStore();

function getToastIcon(type: ToastType): string {
  switch (type) {
    case 'success':
      return '✓';
    case 'error':
      return '✕';
    case 'warning':
      return '⚠';
    case 'info':
    default:
      return 'ℹ';
  }
}
</script>

<style scoped>
.toast-container {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-radius: 6px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  pointer-events: auto;
  animation: toastIn 0.3s ease-out;
  min-width: 250px;
  max-width: 400px;
}

.toast-icon {
  font-size: 16px;
  font-weight: bold;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.toast-message {
  flex: 1;
  font-size: 14px;
  color: #fff;
}

.toast-close {
  background: none;
  border: none;
  color: rgba(255, 255, 255, 0.8);
  font-size: 18px;
  cursor: pointer;
  padding: 0;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: background-color 0.2s;
}

.toast-close:hover {
  background-color: rgba(255, 255, 255, 0.2);
}

.toast-success {
  background-color: #34a853;
}

.toast-success .toast-icon {
  background-color: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.toast-error {
  background-color: #ea4335;
}

.toast-error .toast-icon {
  background-color: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.toast-warning {
  background-color: #fbbc04;
  color: #202124;
}

.toast-warning .toast-message {
  color: #202124;
}

.toast-warning .toast-icon {
  background-color: rgba(0, 0, 0, 0.1);
  color: #202124;
}

.toast-warning .toast-close {
  color: rgba(0, 0, 0, 0.6);
}

.toast-warning .toast-close:hover {
  background-color: rgba(0, 0, 0, 0.1);
}

.toast-info {
  background-color: #1a73e8;
}

.toast-info .toast-icon {
  background-color: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}

@keyframes toastIn {
  from {
    opacity: 0;
    transform: translateX(100%);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
</style>
