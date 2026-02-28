import { invoke } from '@tauri-apps/api/core';

async function testTauri() {
    try {
        const w = await invoke('get_workspaces');
        console.log('Workspaces:', w);
        if (w.length === 0) {
            const newW = await invoke('create_workspace', { name: "Test W" });
            console.log('Created:', newW);
        }
        
        const w2 = await invoke('get_workspaces');
        const activeW = w2[0];
        console.log('Active W:', activeW);
        
        const page = await invoke('create_block', {
            parentId: null,
            blockType: 'page',
            properties: JSON.stringify({text: 'Test'}),
            position: 0,
            workspaceId: activeW.id
        });
        console.log('Page created:', page);
    } catch(e) {
        console.error('ERROR:', e);
    }
}
testTauri();
