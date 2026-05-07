<template>
  <div class="toolbar">
    <div class="toolbar-group">
      <button class="toolbar-btn" :disabled="!canUndo" @click="$emit('undo')" title="撤销 (Ctrl+Z)">↩</button>
      <button class="toolbar-btn" :disabled="!canRedo" @click="$emit('redo')" title="重做 (Ctrl+Y)">↪</button>
    </div>
    
    <div class="toolbar-group">
      <select class="font-size-select" v-model="fontSize" @change="handleFontSizeChange">
        <option value="10">10</option>
        <option value="11">11</option>
        <option value="12" selected>12</option>
        <option value="14">14</option>
        <option value="16">16</option>
        <option value="18">18</option>
        <option value="20">20</option>
        <option value="24">24</option>
        <option value="36">36</option>
      </select>
      <button class="toolbar-btn" :class="{ active: isBold }" @click="toggleBold" title="加粗 (Ctrl+B)">B</button>
      <button class="toolbar-btn" :class="{ active: isItalic }" @click="toggleItalic" title="斜体 (Ctrl+I)">I</button>
      <button class="toolbar-btn" :class="{ active: isUnderline }" @click="toggleUnderline" title="下划线 (Ctrl+U)">U</button>
    </div>
    
    <div class="toolbar-group">
      <div class="color-picker-wrapper">
        <input
          type="color"
          class="color-picker"
          v-model="fontColor"
          @change="handleFontColorChange"
          title="字体颜色"
        />
      </div>
      <div class="color-picker-wrapper">
        <input
          type="color"
          class="color-picker"
          v-model="bgColor"
          @change="handleBgColorChange"
          title="背景颜色"
        />
      </div>
    </div>
    
    <div class="toolbar-group">
      <button class="toolbar-btn" :class="{ active: textAlign === 'left' }" @click="setTextAlign('left')" title="左对齐">◀</button>
      <button class="toolbar-btn" :class="{ active: textAlign === 'center' }" @click="setTextAlign('center')" title="居中对齐">⬛</button>
      <button class="toolbar-btn" :class="{ active: textAlign === 'right' }" @click="setTextAlign('right')" title="右对齐">▶</button>
    </div>
    
    <div class="toolbar-group">
      <select class="align-select" v-model="borderStyle" @change="handleBorderStyleChange" title="边框样式">
        <option value="none">无</option>
        <option value="solid">实线</option>
        <option value="dashed">虚线</option>
        <option value="dotted">点线</option>
        <option value="double">双线</option>
        <option value="thick">粗线</option>
      </select>
      <div class="color-picker-wrapper">
        <input
          type="color"
          class="color-picker"
          v-model="borderColor"
          @change="handleBorderColorChange"
          title="边框颜色"
        />
      </div>
      <div class="border-buttons-wrapper" :class="{ 'border-menu-open': showBorderMenu }" @click.stop>
        <button class="toolbar-btn border-main-btn" @click="toggleBorderMenu" title="边框">
          ⌗
        </button>
        <div v-if="showBorderMenu" class="border-menu">
          <div class="border-menu-row">
            <button class="border-menu-btn" @click="applyBorder('all')" title="全部边框">
              <span class="border-icon border-all"></span>
              全部边框
            </button>
            <button class="border-menu-btn" @click="applyBorder('none')" title="无框线">
              <span class="border-icon border-none"></span>
              无框线
            </button>
          </div>
          <div class="border-menu-divider"></div>
          <div class="border-menu-row">
            <button class="border-menu-btn" @click="applyBorder('top')" title="上边框">
              <span class="border-icon border-top"></span>
              上边框
            </button>
            <button class="border-menu-btn" @click="applyBorder('bottom')" title="下边框">
              <span class="border-icon border-bottom"></span>
              下边框
            </button>
          </div>
          <div class="border-menu-row">
            <button class="border-menu-btn" @click="applyBorder('left')" title="左边框">
              <span class="border-icon border-left"></span>
              左边框
            </button>
            <button class="border-menu-btn" @click="applyBorder('right')" title="右边框">
              <span class="border-icon border-right"></span>
              右边框
            </button>
          </div>
          <div class="border-menu-divider"></div>
          <div class="border-menu-row">
            <button class="border-menu-btn" @click="applyBorder('outer')" title="外边框">
              <span class="border-icon border-outer"></span>
              外边框
            </button>
            <button class="border-menu-btn" @click="applyBorder('inner')" title="内部边框">
              <span class="border-icon border-inner"></span>
              内部边框
            </button>
          </div>
        </div>
      </div>
    </div>
    
    <div class="toolbar-group">
      <button class="toolbar-btn" @click="$emit('merge-cells')" title="合并单元格">⬜⬜→⬛</button>
      <button class="toolbar-btn" @click="$emit('unmerge-cells')" title="拆分单元格">⬛→⬜⬜</button>
    </div>
    
    <div class="toolbar-group">
      <button class="toolbar-btn" @click="$emit('insert-row')" title="插入行">➕行</button>
      <button class="toolbar-btn" @click="$emit('insert-column')" title="插入列">➕列</button>
      <button class="toolbar-btn" @click="$emit('delete-row')" title="删除行">➖行</button>
      <button class="toolbar-btn" @click="$emit('delete-column')" title="删除列">➖列</button>
    </div>
    
    <div class="toolbar-group">
      <select class="align-select" v-model="numberFormat" @change="handleNumberFormatChange">
        <option value="default">常规</option>
        <option value="thousands">千分位</option>
        <option value="percentage">百分比</option>
        <option value="currency">货币</option>
      </select>
    </div>
    
    <div class="toolbar-group">
      <button class="toolbar-btn" @click="$emit('open-conditional-format')" title="条件格式">🎨 条件格式</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import type { CellStyle, BorderStyle, Border } from '@/types';

defineProps<{
  selectionRange: {
    minRow: number;
    minCol: number;
    maxRow: number;
    maxCol: number;
    rowCount: number;
    colCount: number;
  };
}>();

const emit = defineEmits<{
  (e: 'undo'): void;
  (e: 'redo'): void;
  (e: 'set-style', style: Partial<CellStyle>): void;
  (e: 'merge-cells'): void;
  (e: 'unmerge-cells'): void;
  (e: 'insert-row'): void;
  (e: 'insert-column'): void;
  (e: 'delete-row'): void;
  (e: 'delete-column'): void;
  (e: 'open-conditional-format'): void;
}>();

const canUndo = ref(false);
const canRedo = ref(false);
const fontSize = ref(12);
const fontColor = ref('#000000');
const bgColor = ref('#ffffff');
const textAlign = ref<'left' | 'center' | 'right'>('left');
const isBold = ref(false);
const isItalic = ref(false);
const isUnderline = ref(false);
const numberFormat = ref('default');

const borderStyle = ref<BorderStyle>('solid');
const borderColor = ref('#000000');
const borderWidth = ref(1);
const showBorderMenu = ref(false);

function getCurrentBorder(): Border {
  let width = 1;
  if (borderStyle.value === 'thick') {
    width = 3;
  } else if (borderStyle.value === 'double') {
    width = 2;
  }
  
  return {
    style: borderStyle.value === 'none' ? 'none' : borderStyle.value,
    color: borderColor.value,
    width
  };
}

function getClearBorder(): Border {
  return {
    style: 'none',
    color: '#000000',
    width: 0
  };
}

function applyBorder(type: string) {
  const border = getCurrentBorder();
  const clearBorder = getClearBorder();
  
  const style: Partial<CellStyle> = {};
  
  switch (type) {
    case 'all':
      style.borderTop = border;
      style.borderRight = border;
      style.borderBottom = border;
      style.borderLeft = border;
      break;
      
    case 'none':
      style.borderTop = clearBorder;
      style.borderRight = clearBorder;
      style.borderBottom = clearBorder;
      style.borderLeft = clearBorder;
      break;
      
    case 'top':
      style.borderTop = border;
      break;
      
    case 'bottom':
      style.borderBottom = border;
      break;
      
    case 'left':
      style.borderLeft = border;
      break;
      
    case 'right':
      style.borderRight = border;
      break;
      
    case 'outer':
      style.borderTop = border;
      style.borderRight = border;
      style.borderBottom = border;
      style.borderLeft = border;
      break;
      
    case 'inner':
      break;
  }
  
  if (Object.keys(style).length > 0) {
    emit('set-style', style);
  }
  
  showBorderMenu.value = false;
}

function toggleBorderMenu() {
  showBorderMenu.value = !showBorderMenu.value;
}

function handleBorderStyleChange() {
  if (borderStyle.value === 'thick') {
    borderWidth.value = 3;
  } else if (borderStyle.value === 'double') {
    borderWidth.value = 2;
  } else {
    borderWidth.value = 1;
  }
}

function handleBorderColorChange() {
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement;
  if (!target.closest('.border-buttons-wrapper')) {
    showBorderMenu.value = false;
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick);
});

onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick);
});

function handleFontSizeChange() {
  emit('set-style', { fontSize: fontSize.value });
}

function toggleBold() {
  isBold.value = !isBold.value;
  emit('set-style', { fontWeight: isBold.value ? 'bold' : 'normal' });
}

function toggleItalic() {
  isItalic.value = !isItalic.value;
  emit('set-style', { fontStyle: isItalic.value ? 'italic' : 'normal' });
}

function toggleUnderline() {
  isUnderline.value = !isUnderline.value;
  emit('set-style', { textDecoration: isUnderline.value ? 'underline' : 'none' });
}

function handleFontColorChange() {
  emit('set-style', { fontColor: fontColor.value });
}

function handleBgColorChange() {
  emit('set-style', { backgroundColor: bgColor.value });
}

function setTextAlign(align: 'left' | 'center' | 'right') {
  textAlign.value = align;
  emit('set-style', { textAlign: align });
}

function handleNumberFormatChange() {
  emit('set-style', { 
    numberFormat: numberFormat.value as CellStyle['numberFormat']
  });
}
</script>

<style scoped>
.border-buttons-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.border-menu {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 100;
  background-color: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  padding: 8px;
  min-width: 160px;
  margin-top: 2px;
}

.border-menu-row {
  display: flex;
  gap: 4px;
}

.border-menu-btn {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: none;
  background: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  text-align: left;
  transition: background-color 0.2s;
}

.border-menu-btn:hover {
  background-color: var(--secondary-color);
}

.border-icon {
  width: 16px;
  height: 16px;
  display: inline-block;
  position: relative;
}

.border-all::before {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  right: 2px;
  bottom: 2px;
  border: 1px solid #000;
}

.border-none::before {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  right: 2px;
  bottom: 2px;
  border: 1px dashed #ccc;
}

.border-top::before {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  right: 2px;
  border-top: 2px solid #000;
}

.border-bottom::before {
  content: '';
  position: absolute;
  bottom: 2px;
  left: 2px;
  right: 2px;
  border-bottom: 2px solid #000;
}

.border-left::before {
  content: '';
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  border-left: 2px solid #000;
}

.border-right::before {
  content: '';
  position: absolute;
  top: 2px;
  bottom: 2px;
  right: 2px;
  border-right: 2px solid #000;
}

.border-outer::before {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  right: 2px;
  bottom: 2px;
  border: 2px solid #000;
}

.border-inner::before {
  content: '+';
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 12px;
  font-weight: bold;
}

.border-menu-divider {
  height: 1px;
  background-color: var(--border-color);
  margin: 8px 0;
}

.border-main-btn {
  padding-right: 4px !important;
}
</style>
