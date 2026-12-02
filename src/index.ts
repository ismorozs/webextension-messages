const browser = require("webextension-polyfill/dist/browser-polyfill.min");

const STOP_ACTION = `WEBEXTENSION_MESSAGES_STOP_COMMUNICATION`;
const PAUSE_ACTION = `WEBEXTENSION_MESSAGES_PAUSE_COMMUNICATION`;
const RESUME_ACTION = `WEBEXTENSION_MESSAGES_RESUME_COMMUNICATION`;
const EMPTY_FN = () => {};
const RESULT_PROMISES = {} as Record<string, (answerData: unknown) => void | undefined>;
const ACTIONS = {} as Record<string, (message: IMessage) => void>;

browser.runtime.onMessage.addListener((message: IMessage) => {
  if (message.action === STOP_ACTION) {
    stopListening(message.payload);
  }
  if (message.action === RESUME_ACTION) {
    resumeListening(message.payload);
  }
});

function setupCommunication (actions: string[], messagesId = generateId()) {
  const answers = Object.fromEntries(actions.map((action) => [action, EMPTY_FN]));
  const messages = Object.fromEntries(
    actions.map((action) => [
      action,
      (payload: unknown, tabId: unknown) => {
        if (isFunction(payload) || isAsyncFunction(payload)) {
          return (answers[action] = payload as () => void);
        }
        return sendMessageForResult(action, payload, messagesId, tabId as number);
      },
    ]),
  );

  ACTIONS[messagesId] = (message) => onMessage(message, answers);

  browser.runtime.onMessage.addListener(ACTIONS[messagesId]);

  return {
    ...messages,
    stop: (bothSides: boolean) => stopListening(messagesId, bothSides),
    pause: (bothSides: boolean) => pauseListening(messagesId, bothSides),
    resume: (bothSides: boolean) => resumeListening(messagesId, bothSides),
  };
}

async function onMessage (message: IMessage, actions = {} as Record<string, (message: unknown) => void>) {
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
    const payload = isAsyncFunction(answerFunction) ? (await answerFunction()) : answerFunction();
    if (message.resultId) {
      sendMessage(message.action, payload, message.resultId, message.tabId, true);
    }
  }
}

function sendMessageForResult(action: string, payload: unknown, messagesId: string, tabId: number) {
  if (!isListening(messagesId)) {
    return Promise.resolve();
  }
  const { resultId, promise } = createResultPromise();
  sendMessage(action, payload, resultId, tabId);
  return promise;
}

async function sendMessage (action: string, payload: unknown, resultId?: string, tabId?: number, isAnswer?: boolean) {
  const message = { action, payload, resultId, tabId, isAnswer };

  if (isBackgroundScript()) {
    const [tab] = await getCurrentTab();
    if(isTabHostedByExtension(tab)) {
      browser.runtime.sendMessage(message);
    } else {
      browser.tabs.sendMessage(tabId || tab.id, message);
    }
  } else {
    browser.runtime.sendMessage(message);
  }
}

function createResultPromise () {
  const resultId = generateId();

  return {
    promise: new Promise((res) => (RESULT_PROMISES[resultId] = res)),
    resultId,
  };
}

function isBackgroundScript () {
  return (
    window.location.protocol === "chrome-extension:" ||
    window.location.protocol === "moz-extension:"
  );
}

function isTabHostedByExtension (tab: ITab) {
  return window.location.href === tab?.url;
}

function isListening (messagesId: string) {
  return browser.runtime.onMessage.hasListener(ACTIONS[messagesId as keyof typeof ACTIONS]);
}

function generateId () {
  return `${Date.now()}-${Math.random()}`;
}

function getCurrentTab () {
  return browser.tabs.query({ active: true, currentWindow: true });
}

function stopListening(messagesId: string, bothSides?: boolean) {
  pauseListening(messagesId, bothSides);
  delete ACTIONS[messagesId];
}

function pauseListening(messagesId: string, bothSides?: boolean) {
  browser.runtime.onMessage.removeListener(ACTIONS[messagesId as keyof typeof ACTIONS]);

  if (bothSides) {
    sendMessage(STOP_ACTION, messagesId);
  }
}

function resumeListening(messagesId: string, bothSides?: boolean) {
  if (!isListening(messagesId)) {
    browser.runtime.onMessage.addListener(ACTIONS[messagesId as keyof typeof ACTIONS]);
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

export default setupCommunication;
