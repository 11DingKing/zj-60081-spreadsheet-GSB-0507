<template>
  <div class="sheet-tabs">
    <div
      v-for="sheet in sheets"
      :key="sheet.id"
      :class="['sheet-tab', { active: sheet.id === activeSheetId }]"
      @click="$emit('switch-sheet', sheet.id)"
    >
      <template v-if="isRenaming === sheet.id">
        <input
          type="text"
          class="sheet-tab-rename-input"
          v-model="renameValue"
          @blur="commitRename(sheet.id)"
          @keydown="handleRenameKeydown($event, sheet.id)"
          @click.stop
        />
      </template>
      <template v-else>
        {{ sheet.name }}
        <button
          class="sheet-tab-menu"
          @click.stop="toggleMenu(sheet.id)"
        >
          ⋮
        </button>
      </template>
      
      <div
        v-if="activeMenu === sheet.id"
        class="sheet-tab-dropdown"
        @click.stop
      >
        <button class="dropdown-item" @click="startRename(sheet)">
          重命名
        </button>
        <button
          class="dropdown-item danger"
          @click="confirmDelete(sheet.id)"
          :disabled="sheets.length <= 1"
        >
          删除
        </button>
      </div>
    </div>
    
    <button class="add-sheet-btn" @click="$emit('add-sheet')">+</button>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import type { Sheet } from '@/types';

const props = defineProps<{
  sheets: Sheet[];
  activeSheetId: string;
}>();

const emit = defineEmits<{
  (e: 'switch-sheet', sheetId: string): void;
  (e: 'add-sheet'): void;
  (e: 'rename-sheet', sheetId: string, newName: string): void;
  (e: 'delete-sheet', sheetId: string): void;
}>();

const isRenaming = ref<string | null>(null);
const renameValue = ref('');
const activeMenu = ref<string | null>(null);

function toggleMenu(sheetId: string) {
  activeMenu.value = activeMenu.value === sheetId ? null : sheetId;
}

function startRename(sheet: Sheet) {
  isRenaming.value = sheet.id;
  renameValue.value = sheet.name;
  activeMenu.value = null;
}

function commitRename(sheetId: string) {
  if (renameValue.value.trim()) {
    emit('rename-sheet', sheetId, renameValue.value.trim());
  }
  isRenaming.value = null;
}

function handleRenameKeydown(event: KeyboardEvent, sheetId: string) {
  if (event.key === 'Enter') {
    commitRename(sheetId);
  } else if (event.key === 'Escape') {
    isRenaming.value = null;
  }
}

function confirmDelete(sheetId: string) {
  if (confirm('确定要删除这个工作表吗？')) {
    emit('delete-sheet', sheetId);
  }
  activeMenu.value = null;
}

watch(() => props.activeSheetId, () => {
  activeMenu.value = null;
  isRenaming.value = null;
});
</script>
