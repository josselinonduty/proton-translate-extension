import { browser } from 'wxt/browser';

import type { Message } from './protocol';

export const sendMessage = <T = unknown>(message: Message): Promise<T> => browser.runtime.sendMessage(message);

export const extensionOrigin = () => browser.runtime.getURL('/').replace(/\/$/, '');
