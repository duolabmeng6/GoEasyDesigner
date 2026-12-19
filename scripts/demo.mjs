import path from 'node:path'
import {createProject, initialData} from '../desktop/projects.cjs'

const parent = path.resolve(process.argv[2] || 'out')
const name = process.argv[3] || 'HelloWindow'
const result = await createProject(parent, name, await initialData('hello'))
console.log('示例项目已生成', result.dir)
