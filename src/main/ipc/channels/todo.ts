import { handle } from '../handle'
import {
  validateTodoCreate,
  validateTodoDelete,
  validateTodoList,
  validateTodoSetStatus,
  validateTodoUpdate
} from '../validate'
import type { TodoService } from '../../services/todoService'

export function registerTodoChannels(todos: TodoService): void {
  handle('todo:list', validateTodoList, (input) => todos.list(input))
  handle('todo:create', validateTodoCreate, (input) => todos.create(input))
  handle('todo:update', validateTodoUpdate, (input) => todos.updateContent(input))
  handle('todo:delete', validateTodoDelete, (input) => todos.delete(input))
  handle('todo:setStatus', validateTodoSetStatus, (input) => todos.setStatus(input))
}
