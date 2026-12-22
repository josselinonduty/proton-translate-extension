import { browser, type Browser } from 'wxt/browser';

import type { TranslateEvent, TranslateRequest } from '../lib/protocol';
import { closeEngine, openEngine, wakeEngine } from './engine-host';

type Port = Browser.runtime.Port;

const IDLE_ALARM = 'engine-idle';

/** Passes translations from the popups to the hidden frame, one at a time, and the answers back. */
export const createTranslator = () => {
    let engine: Port | undefined;
    let engineReady: ((port: Port) => void)[] = [];
    let job: { id: number; client: Port } | undefined;
    let jobs = 0;

    const getEngine = async () => {
        if (engine) {
            return engine;
        }
        const connected = new Promise<Port>((resolve) => engineReady.push(resolve));
        const timeout = new Promise<undefined>((resolve) => setTimeout(resolve, 20_000));
        await openEngine();
        // A frame that is already loaded has to be asked to connect again.
        const wake = setInterval(() => void wakeEngine(), 500);
        const port = await Promise.race([connected, timeout]);
        clearInterval(wake);
        if (!port) {
            await closeEngine();
        }
        return port;
    };

    const fail = (client: Port, message: string) =>
        client.postMessage({ type: 'error', message } satisfies TranslateEvent);

    const translate = async (client: Port, request: TranslateRequest) => {
        if (job && job.client !== client) {
            fail(job.client, 'Another translation was started.');
        }
        const id = ++jobs;
        job = { id, client };
        browser.alarms.create(IDLE_ALARM, { delayInMinutes: 10 });
        try {
            const port = await getEngine();
            if (job?.id !== id) {
                return;
            }
            if (!port) {
                return fail(client, 'Proton Translate did not load.');
            }
            port.postMessage({ ...request, jobId: id });
        } catch (error) {
            fail(client, error instanceof Error ? error.message : String(error));
        }
    };

    browser.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === IDLE_ALARM && !job) {
            void closeEngine();
        }
    });

    return {
        /** The hidden frame. */
        connectEngine(port: Port) {
            engine = port;
            engineReady.forEach((resolve) => resolve(port));
            engineReady = [];
            port.onDisconnect.addListener(() => {
                if (engine !== port) {
                    return;
                }
                engine = undefined;
                if (job) {
                    fail(job.client, 'Proton Translate was reloaded. Try again.');
                    job = undefined;
                }
            });
            port.onMessage.addListener(({ jobId, event }: { jobId: number; event: TranslateEvent }) => {
                if (job?.id !== jobId) {
                    return;
                }
                job.client.postMessage(event);
                if (event.type !== 'progress') {
                    job = undefined;
                }
            });
        },
        /** A popup or card that wants translations. */
        connectClient(port: Port) {
            port.onMessage.addListener((request: TranslateRequest) => void translate(port, request));
            port.onDisconnect.addListener(() => {
                if (job?.client === port) {
                    job = undefined;
                }
            });
        },
    };
};
