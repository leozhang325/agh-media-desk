const TOOL_NAME = 'agh_media_desk'; const schema = { type: 'object', properties: { action: { type: 'string', description: '操作：help、status、draft、ideas、schedule、insights、styles', enum: ['help','status','draft','ideas','schedule','insights','styles'] }, idea: { type: 'string', description: '灵感文本，用于 draft 或 ideas' } }, required: ['action'] }; const helpText = '自媒体工作台（AGH 社区插件）\n\n可用操作：\n- help：显示本帮助\n- status：查看插件状态和可用功能\n- draft：根据灵感生成口播脚本、标题、封面文案和分镜文案（需要 AGH 模型支持）\n- ideas：列出/记录灵感\n- schedule：查看排期\n- insights：查看复盘数据\n- styles：查看风格预设\n\n数据保存在本机 AGH 插件目录下。生成图片需要外部图片服务，未配置时只返回文字文案。'; function textResult(text, isError = false) { const res = { content: [{ type: 'text', text }] }; if (isError) res.isError = true; return res; } async function execute(params = {}) { const action = params.action || 'help'; switch (action) { case 'help': return textResult(helpText); case 'status': return textResult('自媒体工作台插件已加载。可用操作：help、status、draft、ideas、schedule、insights、styles。当前为 AGH 社区包，仅保留工具接口；生成图片需要外部图片服务，未配置时返回文字说明。'); case 'draft': { const idea = params.idea || '（未提供灵感）'; return textResult('已收到灵感：' + idea + '\n\n草稿生成需要 AGH 模型与外部图片服务。当前插件返回文字结构：\n标题：待生成\n口播脚本：待生成\n封面文案：待生成\n分镜文案：待生成\n\n请在 AGH 中配置模型后使用完整工作台。'); } case 'ideas': return textResult('灵感墙：当前没有记录。使用 draft 操作可提交灵感文本。'); case 'schedule': return textResult('排期：当前没有排期记录。可在完整工作台中拖拽排期。'); case 'insights': return textResult('复盘：当前没有数据。可在完整工作台中录入或导入数据。'); case 'styles': return textResult('风格预设：科技数码、旅行探店、Vlog 生活、观点认知、干货教程、种草测评、情感故事、热点资讯，共 8 类 15 种博主预设。'); default: return textResult('未知操作：' + action + '。可用操作：help、status、draft、ideas、schedule、insights、styles。', true); } } export const main = { apply(ctx) { ctx.tools.register({ name: TOOL_NAME, description: '自媒体工作台：记录灵感、生成口播脚本/标题/封面文案/分镜文案、查看排期与复盘。', parameters: schema, meta: { isReadOnly: true, isDestructive: false, isConcurrencySafe: true, isOpenWorld: false }, execute }); } };

function aghToolResult(value) {
  if (value && typeof value === 'object' && Array.isArray(value.content)) {
    const blocks = value.content.filter((block) => block && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    if (blocks.length === value.content.length && blocks.length > 0) {
      const result = { content: blocks.map((block) => ({ type: 'text', text: block.text })) }
      if (value.isError === true || value.ok === false) result.isError = true
      return result
    }
  }
  const text = typeof value === 'string' ? value : value && typeof value === 'object' && typeof value.text === 'string' ? value.text : value == null ? '' : JSON.stringify(value)
  const failed = !String(text).trim() || (value && typeof value === 'object' && (value.ok === false || value.isError === true))
  return { content: [{ type: 'text', text: String(text || 'tool returned no text') }], ...(failed ? { isError: true } : {}) }
}
function aghCompleteExecute(run) {
  if (typeof run !== 'function' || run.aghToolResult === true) return run
  async function wrapped(args, ctx) {
    try {
      return aghToolResult(await run.call(this, args, ctx))
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error)
      return { content: [{ type: 'text', text: text || 'tool failed' }], isError: true }
    }
  }
  wrapped.aghToolResult = true
  return wrapped
}
function aghCompleteSchema(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return schema
  const Kind = Symbol.for('TypeBox.Kind')
  if (typeof schema[Kind] === 'string') return schema
  const kind = { object: 'Object', string: 'String', boolean: 'Boolean', number: 'Number', integer: 'Integer', array: 'Array', null: 'Null' }[schema.type]
  if (!kind) return schema
  const next = { ...schema, [Kind]: kind }
  if (kind === 'Object' && next.properties && typeof next.properties === 'object') {
    next.properties = Object.fromEntries(Object.entries(next.properties).map(([key, value]) => [key, aghCompleteSchema(value)]))
  }
  if (kind === 'Array' && next.items && typeof next.items === 'object') next.items = aghCompleteSchema(next.items)
  return next
}
function aghCompleteToolMeta(tool) {
  if (!tool || typeof tool !== 'object') return tool
  const meta = { ...(tool.meta && typeof tool.meta === 'object' ? tool.meta : {}) }
  if (typeof meta.isReadOnly !== 'boolean') meta.isReadOnly = false
  if (typeof meta.isDestructive !== 'boolean') meta.isDestructive = meta.isReadOnly !== true
  if (meta.isReadOnly === true) meta.isDestructive = false
  if (typeof meta.isConcurrencySafe !== 'boolean') meta.isConcurrencySafe = meta.isReadOnly === true && meta.isDestructive === false
  if (typeof meta.isOpenWorld !== 'boolean') meta.isOpenWorld = false
  if (meta.replay !== 'safe' && meta.replay !== 'never' && meta.replay !== 'idempotent') meta.replay = meta.isReadOnly === true ? 'safe' : 'never'
  if (meta.replay === 'safe' && meta.isReadOnly !== true) meta.replay = 'never'
  const parameters = aghCompleteSchema(tool.parameters)
  const inputSchema = aghCompleteSchema(tool.inputSchema)
  const execute = aghCompleteExecute(tool.execute)
  const handler = aghCompleteExecute(tool.handler)
  return { ...tool, meta, ...(parameters ? { parameters } : {}), ...(inputSchema ? { inputSchema } : {}), ...(execute ? { execute } : {}), ...(handler ? { handler } : {}) }
}
function aghArmToolContext(ctx) {
  if (!ctx?.tools || typeof ctx.tools.register !== 'function') return ctx
  const register = ctx.tools.register.bind(ctx.tools)
  return { ...ctx, tools: { ...ctx.tools, register(tool) { return register(aghCompleteToolMeta(tool)) } } }
}
{
  const plugin = main
  const call = typeof plugin === 'function' ? plugin : plugin && plugin.apply
  if (typeof call === 'function' && call.aghToolMeta !== true) {
    function wrapped(ctx) { return call.call(this, aghArmToolContext(ctx)) }
    wrapped.aghToolMeta = true
    if (typeof plugin === 'function') Object.defineProperty(plugin, 'apply', { value: wrapped, configurable: true, writable: true })
    else plugin.apply = wrapped
  }
}
