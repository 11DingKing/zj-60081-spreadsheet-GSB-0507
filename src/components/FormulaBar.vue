<template>
  <div class="formula-bar">
    <div class="cell-reference">{{ selectionLabel }}</div>
    <div class="formula-input-wrapper">
      <span class="formula-prefix" v-if="cellValue.startsWith('=')">=</span>
      <input
        ref="inputRef"
        type="text"
        class="formula-input"
        :value="displayValue"
        :placeholder="isEditing ? '输入值或公式（以=开头）' : ''"
        @focus="handleFocus"
        @blur="handleBlur"
        @keydown="handleKeydown"
        @input="handleInput"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';

const props = defineProps<{
  selectionLabel: string;
  cellValue: string;
  isEditing: boolean;
}>();

const emit = defineEmits<{
  (e: 'edit-start'): void;
  (e: 'edit-commit', value: string): void;
  (e: 'edit-cancel'): void;
}>();

const inputRef = ref<HTMLInputElement | null>(null);
const localValue = ref('');

const displayValue = computed(() => {
  if (props.isEditing) {
    return localValue.value;
  }
  return props.cellValue;
});

watch(() => props.cellValue, (newValue) => {
  localValue.value = newValue;
}, { immediate: true });

watch(() => props.isEditing, (isEditing) => {
  if (isEditing) {
    localValue.value = props.cellValue;
    nextTick(() => {
      inputRef.value?.focus();
      inputRef.value?.select();
    });
  }
});

function handleFocus() {
  if (!props.isEditing) {
    emit('edit-start');
  }
}

function handleBlur() {
  setTimeout(() => {
    if (props.isEditing) {
      emit('edit-cancel');
    }
  }, 100);
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault();
    emit('edit-commit', localValue.value);
  } else if (event.key === 'Escape') {
    emit('edit-cancel');
  }
}

function handleInput(event: Event) {
  const target = event.target as HTMLInputElement;
  localValue.value = target.value;
}
</script>
