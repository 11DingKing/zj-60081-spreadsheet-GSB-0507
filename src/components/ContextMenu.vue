<template>
  <div
    class="context-menu"
    :style="{ left: x + 'px', top: y + 'px' }"
  >
    <button class="context-menu-item" @click="$emit('undo')" :disabled="!canUndo">
      撤销 (Ctrl+Z)
    </button>
    <button class="context-menu-item" @click="$emit('redo')" :disabled="!canRedo">
      重做 (Ctrl+Y)
    </button>
    <div class="context-menu-divider"></div>
    <button class="context-menu-item" @click="$emit('cut')">
      剪切 (Ctrl+X)
    </button>
    <button class="context-menu-item" @click="$emit('copy')">
      复制 (Ctrl+C)
    </button>
    <button class="context-menu-item" @click="$emit('paste')">
      粘贴 (Ctrl+V)
    </button>
    <div class="context-menu-divider"></div>
    <button class="context-menu-item" @click="$emit('insert-row')">
      插入行
    </button>
    <button class="context-menu-item" @click="$emit('insert-column')">
      插入列
    </button>
    <button class="context-menu-item" @click="$emit('delete-row')">
      删除行
    </button>
    <button class="context-menu-item" @click="$emit('delete-column')">
      删除列
    </button>
    <div class="context-menu-divider"></div>
    <button class="context-menu-item" @click="$emit('merge-cells')">
      合并单元格
    </button>
    <button class="context-menu-item" @click="$emit('unmerge-cells')">
      拆分单元格
    </button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';

defineProps<{
  x: number;
  y: number;
  canUndo: boolean;
  canRedo: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'undo'): void;
  (e: 'redo'): void;
  (e: 'cut'): void;
  (e: 'copy'): void;
  (e: 'paste'): void;
  (e: 'insert-row'): void;
  (e: 'insert-column'): void;
  (e: 'delete-row'): void;
  (e: 'delete-column'): void;
  (e: 'merge-cells'): void;
  (e: 'unmerge-cells'): void;
}>();

function handleClickOutside(event: MouseEvent) {
  const target = event.target as HTMLElement;
  if (!target.closest('.context-menu')) {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('click', handleClickOutside);
  window.addEventListener('contextmenu', handleClickOutside);
});

onUnmounted(() => {
  window.removeEventListener('click', handleClickOutside);
  window.removeEventListener('contextmenu', handleClickOutside);
});
</script>
