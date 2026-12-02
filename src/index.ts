const browser = require("webextension-polyfill/dist/browser-polyfill.min");

import type {
  IMessage,
  ITab,
  IMessageActions,
} from './types';

const STOP_ACTION = `WEBEXTENSION_MESSAGES_STOP_COMMUNICATION`;
const RESUME_ACTION = `WEBEXTENSION_MESSAGES_RESUME_COMMUNICATION`;
const EMPTY_FN = () => Promise.resolve();
const RESULT_PROMISES = {} as Record<
  string,
  (answerData: unknown) => void | undefined
>;
const ACTIONS = {} as Record<string, (message: IMessage) => void>;

browser.runtime.onMessage.addListener((message: IMessage) => {
  if (message.action === STOP_ACTION) {
    stopListening(message.payload);
  }
  if (message.action === RESUME_ACTION) {
    resumeListening(message.payload);
  }
});

function setupCommunication(actions: string[] | string, id = generateId()) {
  const [messagesNames, messagesId] = isArray(actions)
    ? [actions as string[], id]
    : [[actions as string], actions as string];

  const answers = Object.fromEntries(
    messagesNames.map((messagesName) => [messagesName, EMPTY_FN]),
  );
  const messages = Object.fromEntries(
    messagesNames.map((messagesName) => [
      messagesName,
      (payload?: unknown, tabId?: number) =>
        addHandlerOrSendMessage(
          answers,
          messagesName,
          messagesId,
          payload,
          tabId!,
        ),
    ]),
  );

  ACTIONS[messagesId] = (message) => onMessage(message, answers);

  browser.runtime.onMessage.addListener(ACTIONS[messagesId]);

  const contorls = {
    stop: (bothSides: boolean) => stopListening(messagesId, bothSides),
    resume: (bothSides: boolean) => resumeListening(messagesId, bothSides),
  };

  return Object.assign(
    addHandlerOrSendMessage.bind(
      null,
      answers,
      Object.keys(messages)[0],
      messagesId,
    ),
    {
      ...contorls,
      $: contorls,
      ...messages,
      
    },
  ) as unknown as IMessageActions;
}

function addHandlerOrSendMessage(
  answers: Record<string, () => Promise<unknown>>,
  messageName: string,
  messagesId: string,
  payload: unknown,
  tabId?: number,
) {
  if (isFunction(payload) || isAsyncFunction(payload)) {
    (answers[messageName] = payload as () => Promise<unknown>);
  }
  return sendMessageForResult(
    messageName,
    payload,
    messagesId,
    tabId!,
  );
}

async function onMessage(
  message: IMessage,
  actions = {} as Record<string, (message: unknown) => void>,
) {
  if (RESULT_PROMISES[message.resultId]) {
    RESULT_PROMISES[message.resultId](message.payload);
    delete RESULT_PROMISES[message.resultId];
    return;
  }

  if (message.isAnswer) {
    return;
  }

  if (actions[message.action]) {
    const answerFunction = actions[message.action].bind(null, message.payload);
    const payload = isAsyncFunction(answerFunction)
      ? await answerFunction()
      : answerFunction();
    if (message.resultId) {
      sendMessage(
        message.action,
        payload,
        message.resultId,
        message.tabId,
        true,
      );
    }
  }
}

function sendMessageForResult(
  action: string,
  payload: unknown,
  messagesId: string,
  tabId: number,
) {
  if (!isListening(messagesId)) {
    return Promise.resolve();
  }
  const { resultId, promise } = createResultPromise();
  sendMessage(action, payload, resultId, tabId);
  return promise;
}

async function sendMessage(
  action: string,
  payload: unknown,
  resultId?: string,
  tabId?: number,
  isAnswer?: boolean,
) {
  const message = { action, payload, resultId, tabId, isAnswer };

  if (isBackgroundScript()) {
    const [tab] = await getCurrentTab();
    if (isTabHostedByExtension(tab)) {
      browser.runtime.sendMessage(message);
    } else {
      browser.tabs.sendMessage(tabId || tab.id, message);
    }
  } else {
    browser.runtime.sendMessage(message);
  }
}

function createResultPromise() {
  const resultId = generateId();

  return {
    promise: new Promise((res) => (RESULT_PROMISES[resultId] = res)),
    resultId,
  };
}

function isBackgroundScript() {
  return (
    window.location.protocol === "chrome-extension:" ||
    window.location.protocol === "moz-extension:"
  );
}

function isTabHostedByExtension(tab: ITab) {
  return window.location.href === tab?.url;
}

function isListening(messagesId: string) {
  return browser.runtime.onMessage.hasListener(
    ACTIONS[messagesId as keyof typeof ACTIONS],
  );
}

function generateId() {
  return `${Date.now()}-${Math.random()}`;
}

function getCurrentTab() {
  return browser.tabs.query({ active: true, currentWindow: true });
}

function stopListening(messagesId: string, bothSides?: boolean) {
  browser.runtime.onMessage.removeListener(
    ACTIONS[messagesId as keyof typeof ACTIONS],
  );

  if (bothSides) {
    sendMessage(STOP_ACTION, messagesId);
  }
}

function resumeListening(messagesId: string, bothSides?: boolean) {
  if (!isListening(messagesId)) {
    browser.runtime.onMessage.addListener(
      ACTIONS[messagesId as keyof typeof ACTIONS],
    );
  }

  if (bothSides) {
    sendMessage(RESUME_ACTION, messagesId);
  }
}

function getObjectType(obj: unknown) {
  return Object.prototype.toString.call(obj);
}

function isFunction(obj: unknown) {
  return getObjectType(obj) === "[object Function]";
}

function isAsyncFunction(obj: unknown) {
  return getObjectType(obj) === "[object AsyncFunction]";
}

function isArray(obj: unknown) {
  return getObjectType(obj) === "[object Array]";
}

export default setupCommunication;
