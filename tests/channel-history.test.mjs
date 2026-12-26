import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
function load(name, bindings = {}) {
  const start = app.indexOf(`function ${name}(`);
  const end = app.indexOf(name === 'validateChannelSetupDraft' ? '\n}' : '\n  }', start);
  assert.ok(start >= 0 && end > start);
  const code = (name === 'validateChannelSetupDraft' ? '' : 'async ') + app.slice(start, end + (name === 'validateChannelSetupDraft' ? 2 : 4));
  return new Function(...Object.keys(bindings), ts.transpile(code, {target: ts.ScriptTarget.ES2022}) + `;return ${name}`)(...Object.values(bindings));
}
const validate = load('validateChannelSetupDraft');
test('Telegram accepts comma-separated numeric IDs and rejects invalid or duplicate entries', () => {
  const check = ids => validate({channelType:'telegram', displayName:'Team', channelId:'existing', botToken:'', operatorTelegramUserIds:ids}, true);
  assert.deepEqual(check('123, 456'), {});
  assert.ok(check('123,123').operatorTelegramUserIds);
  assert.ok(check('123,me').operatorTelegramUserIds);
});
test('WhatsApp accepts numeric Meta identifiers without rounding long values', () => {
  const draft = {channelType:'whatsapp', displayName:'Team', accessToken:'example', appSecret:'example', phoneNumberId:'123456789012345678', wabaId:'123456789012345679'};
  assert.deepEqual(validate(draft, true), {});
  assert.ok(validate({...draft,wabaId:'abc'}, true).wabaId);
});

test('reopening long chats shows the latest exchange in chronological order', async () => {
  const history = Array.from({length:202}, (_,i) => ({role:i%2 ? 'assistant':'user',content:String(i)}));
  const query = {select(){return this}, eq(){return this}, in(){return this},
    order(_, {ascending}) { this.rows = ascending ? history : [...history].reverse(); return this; },
    limit(n){return {data:this.rows.slice(0,n)}}};
  let messages;
  const noop = () => {};
  const resume = load('resumeChatConversation', {org:{id:'org'}, chatAgent:{}, supabase:{from:()=>query},
    setChatMessages: rows => {messages = rows}, setChatBusy:noop,setChatError:noop,setChatFailureCode:noop,
    setChatConversationId:noop,setChatProviderNotice:noop,setChatSources:noop,setChatSearchQueries:noop,
    setChatSearchSuggestionHtml:noop,setChatRetryMessage:noop,setChatRetryable:noop,setChatDraft:noop});
  await resume({id:'thread'});
  assert.deepEqual(messages.slice(-2),history.slice(-2));
});
