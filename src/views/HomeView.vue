<template>
  <div class="home-view">
    <header class="home-header">
      <h1>在线电子表格编辑器</h1>
      <button class="new-workbook-btn" @click="createNewWorkbook">
        新建工作簿
      </button>
    </header>
    
    <main class="home-content">
      <div class="workbooks-list">
        <h2>我的工作簿</h2>
        
        <template v-if="workbookStore.workbooks.length > 0">
          <div
            v-for="workbook in workbookStore.workbooks"
            :key="workbook.id"
            class="workbook-item"
            @click="openWorkbook(workbook.id)"
          >
            <div class="workbook-info">
              <div class="workbook-name">{{ workbook.name }}</div>
              <div class="workbook-date">
                最后修改: {{ formatDate(workbook.updatedAt) }}
              </div>
            </div>
            <div class="workbook-actions" @click.stop>
              <button class="action-btn" @click="renameWorkbook(workbook)">
                重命名
              </button>
              <button class="action-btn delete" @click="deleteWorkbook(workbook.id)">
                删除
              </button>
            </div>
          </div>
        </template>
        
        <template v-else>
          <div class="empty-state">
            <p>还没有工作簿，点击"新建工作簿"开始吧</p>
          </div>
        </template>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useWorkbookStore } from '@/stores/workbookStore';

const router = useRouter();
const workbookStore = useWorkbookStore();

onMounted(async () => {
  await workbookStore.loadAllWorkbooks();
});

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN');
}

async function createNewWorkbook() {
  const workbook = workbookStore.createNewWorkbook();
  await workbookStore.saveCurrentWorkbook();
  router.push(`/editor/${workbook.id}`);
}

function openWorkbook(workbookId: string) {
  router.push(`/editor/${workbookId}`);
}

function renameWorkbook(workbook: any) {
  const newName = prompt('输入新的工作簿名称:', workbook.name);
  if (newName && newName.trim()) {
    workbook.name = newName.trim();
    workbook.updatedAt = Date.now();
    workbookStore.saveCurrentWorkbook();
  }
}

async function deleteWorkbook(workbookId: string) {
  if (confirm('确定要删除这个工作簿吗？此操作不可撤销。')) {
    await workbookStore.deleteWorkbookById(workbookId);
  }
}
</script>
