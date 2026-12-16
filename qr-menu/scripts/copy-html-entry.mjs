import { copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const workspaceRoot = process.cwd()
const generatedEntry = resolve(workspaceRoot, '../ury/public/qr-menu/index.html')
const frappeEntry = resolve(workspaceRoot, '../ury/www/qr-menu.html')

await copyFile(generatedEntry, frappeEntry)
