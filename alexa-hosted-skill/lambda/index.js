/*
 * Custom Alexa Skill for controlling Fire TV using Polish commands.
 *
 * This skill demonstrates how to build a multilingual interaction model
 * even when the target language is not natively supported by the Alexa
 * Skills Kit.  Polish utterances are mapped to intents which then
 * trigger backend logic.  The backend can be extended to call a
 * downstream API or execute a local command (for example via ADB) to
 * control a Fire TV device.  See the accompanying shell script
 * ``firetv-control.sh`` for a practical example of how to send
 * ADB key events to a Fire TV.
 *
 * Written for Node.js 14+ using the ``ask-sdk-core`` library.  When
 * deploying to AWS Lambda or a self‑hosted endpoint, be sure to
 * bundle the ``ask-sdk-core`` dependency or include it in the
 * Lambda layer.  You can install the dependency locally with:
 * ``npm install ask-sdk-core``.
 */

const Alexa = require('ask-sdk-core');
const https = require('https');

// Helper function to optionally send a command to an external endpoint.
// This function demonstrates how to integrate with a local service
// responsible for talking to your Fire TV over ADB.  The service
// should expose a simple HTTP API accepting a command string.  For
// example, you could run a Node.js/Express app on your local network
// that listens for POST requests and triggers the ``firetv-control.sh``
// script accordingly.
function postCommand(command) {
  return new Promise((resolve, reject) => {
    const endpoint = process.env.COMMAND_ENDPOINT;
    if (!endpoint) {
      // If no endpoint is configured, resolve immediately.  This
      // allows the skill to operate in a simulation environment
      // without performing any network I/O.
      return resolve();
    }
    const data = JSON.stringify({ command });
    const url = new URL(endpoint);
    const options = {
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    };
    const req = https.request(options, (res) => {
      res.on('data', () => {});
      res.on('end', () => resolve());
    });
    req.on('error', (err) => reject(err));
    req.write(data);
    req.end();
  });
}

// APL document to display a simple card on Fire TV.  It shows the
// command being executed and a secondary line of text.  The design
// uses responsive dimensions so it scales across devices.  See
// ``apl_document.json`` in this directory for a standalone version.
const APL_DOCUMENT = {
  type: 'APL',
  version: '1.7',
  import: [
    {
      name: 'alexa-layouts',
      version: '1.3.0',
    },
  ],
  mainTemplate: {
    parameters: ['payload'],
    items: [
      {
        type: 'Container',
        width: '100vw',
        height: '100vh',
        items: [
          {
            type: 'Text',
            text: '${payload.title}',
            style: 'textStylePrimary1',
            maxLines: 1,
            alignSelf: 'center',
            shrink: 1,
          },
          {
            type: 'Text',
            text: '${payload.message}',
            style: 'textStylePrimary3',
            maxLines: 2,
            alignSelf: 'center',
            shrink: 1,
          },
        ],
      },
    ],
  },
};

/*
 * Generic handler template.  Each intent handler triggers a voice
 * response in Polish and optionally dispatches a command via HTTP.
 */
function createIntentHandler(intentName, command, speakPolish) {
  return {
    canHandle(handlerInput) {
      return (
        Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
        Alexa.getIntentName(handlerInput.requestEnvelope) === intentName
      );
    },
    async handle(handlerInput) {
      // Attempt to send the command to the downstream endpoint.
      try {
        await postCommand(command);
      } catch (err) {
        console.error('Command dispatch failed:', err);
      }
      const title = speakPolish;
      const message = `Polecenie \"${command}\" zostało wysłane.`;
      const responseBuilder = handlerInput.responseBuilder;
      if (
        Alexa.getSupportedInterfaces(handlerInput.requestEnvelope)[
          'Alexa.Presentation.APL'
        ]
      ) {
        responseBuilder.addDirective({
          type: 'Alexa.Presentation.APL.RenderDocument',
          version: '1.7',
          document: APL_DOCUMENT,
          datasources: {
            payload: {
              title,
              message,
            },
          },
        });
      }
      return responseBuilder
        .speak(`${speakPolish}. ${message}`)
        .withSimpleCard(title, message)
        .getResponse();
    },
  };
}

// Launch request handler.  Greets the user and provides help in Polish.
const LaunchRequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest'
    );
  },
  handle(handlerInput) {
    const speakOutput =
      'Witaj w umiejętności Pilot Telewizji. Możesz powiedzieć: odtwarzaj, pauza, zatrzymaj, następny, poprzedni, głośniej lub ciszej.';
    const responseBuilder = handlerInput.responseBuilder;
    if (
      Alexa.getSupportedInterfaces(handlerInput.requestEnvelope)[
        'Alexa.Presentation.APL'
      ]
    ) {
      responseBuilder.addDirective({
        type: 'Alexa.Presentation.APL.RenderDocument',
        version: '1.7',
        document: APL_DOCUMENT,
        datasources: {
          payload: {
            title: 'Witaj!',
            message: 'Jak mogę pomóc w sterowaniu Fire TV?'
          },
        },
      });
    }
    return responseBuilder
      .speak(speakOutput)
      .reprompt('Jaką komendę mam wykonać?')
      .withSimpleCard('Pilot Telewizji', speakOutput)
      .getResponse();
  },
};

// Define custom intent handlers using the helper.
const PlayIntentHandler = createIntentHandler(
  'PlayIntent',
  'play',
  'Odtwarzam'
);
const PauseIntentHandler = createIntentHandler(
  'PauseIntent',
  'pause',
  'Wstrzymuję'
);
const StopIntentHandler = createIntentHandler(
  'StopIntent',
  'stop',
  'Zatrzymuję'
);
const NextIntentHandler = createIntentHandler(
  'NextIntent',
  'next',
  'Przechodzę do następnego'
);
const PreviousIntentHandler = createIntentHandler(
  'PreviousIntent',
  'previous',
  'Przechodzę do poprzedniego'
);
const VolumeUpIntentHandler = createIntentHandler(
  'VolumeUpIntent',
  'volume-up',
  'Zwiększam głośność'
);
const VolumeDownIntentHandler = createIntentHandler(
  'VolumeDownIntent',
  'volume-down',
  'Zmniejszam głośność'
);

// LaunchAppIntent handler for launching specific applications.
// It reads the App slot and maps it to a command that the back‑end can
// interpret.  Supported applications include Netflix, CDA and telewizja
// (the GonetTV app).  Adjust the slot values in the interaction model
// accordingly if you add more apps.
const LaunchAppIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'LaunchAppIntent'
    );
  },
  async handle(handlerInput) {
    const slots = handlerInput.requestEnvelope.request.intent.slots;
    const appSlot = slots && slots.App && slots.App.value ? slots.App.value.toLowerCase() : '';
    let command;
    let speakPolish;
    switch (appSlot) {
      case 'netflix':
        command = 'launch-netflix';
        speakPolish = 'Uruchamiam Netflix';
        break;
      case 'cda':
        command = 'launch-cda';
        speakPolish = 'Uruchamiam CDA';
        break;
      default:
        // Treat any other value as telewizja (GonetTV)
        command = 'launch-television';
        speakPolish = 'Uruchamiam telewizję';
        break;
    }
    try {
      await postCommand(command);
    } catch (err) {
      console.error('Command dispatch failed:', err);
    }
    const title = speakPolish;
    const message = `Polecenie \"${command}\" zostało wysłane.`;
    const responseBuilder = handlerInput.responseBuilder;
    if (
      Alexa.getSupportedInterfaces(handlerInput.requestEnvelope)[
        'Alexa.Presentation.APL'
      ]
    ) {
      responseBuilder.addDirective({
        type: 'Alexa.Presentation.APL.RenderDocument',
        version: '1.7',
        document: APL_DOCUMENT,
        datasources: {
          payload: {
            title,
            message,
          },
        },
      });
    }
    return responseBuilder
      .speak(`${speakPolish}. ${message}`)
      .withSimpleCard(title, message)
      .getResponse();
  },
};

// Standard help handler.  Provides assistance in Polish.
const HelpIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent'
    );
  },
  handle(handlerInput) {
    const speakOutput =
      'Możesz powiedzieć: odtwarzaj, pauza, zatrzymaj, następny, poprzedni, głośniej lub ciszej. Jak mogę pomóc?';
    return handlerInput.responseBuilder
      .speak(speakOutput)
      .reprompt('Jaką komendę mam wykonać?')
      .withSimpleCard('Pomoc', speakOutput)
      .getResponse();
  },
};

// Standard cancel/stop handler.  Ends the session politely.
const CancelAndStopIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      (Alexa.getIntentName(handlerInput.requestEnvelope) ===
        'AMAZON.CancelIntent' ||
        Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.StopIntent')
    );
  },
  handle(handlerInput) {
    const speakOutput = 'Do widzenia!';
    return handlerInput.responseBuilder
      .speak(speakOutput)
      .withSimpleCard('Do widzenia', speakOutput)
      .getResponse();
  },
};

// Fallback handler for unrecognized utterances.
const FallbackIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent'
    );
  },
  handle(handlerInput) {
    const speakOutput =
      'Przepraszam, nie zrozumiałem polecenia. Powiedz proszę inną komendę, na przykład: pauza lub następny.';
    return handlerInput.responseBuilder
      .speak(speakOutput)
      .reprompt('Jaką komendę mam wykonać?')
      .withSimpleCard('Nie rozumiem', speakOutput)
      .getResponse();
  },
};

// Session ended handler.  Notifies when a session ends.
const SessionEndedRequestHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) ===
      'SessionEndedRequest'
    );
  },
  handle(handlerInput) {
    console.log(
      `Session ended with reason: ${handlerInput.requestEnvelope.request.reason}`
    );
    // No response necessary.
    return handlerInput.responseBuilder.getResponse();
  },
};

// Error handler to catch and log unexpected errors.
const ErrorHandler = {
  canHandle() {
    return true;
  },
  handle(handlerInput, error) {
    console.error(`Error handled: ${error.message}`);
    const speakOutput =
      'Wystąpił błąd podczas przetwarzania polecenia. Spróbuj ponownie.';
    return handlerInput.responseBuilder
      .speak(speakOutput)
      .reprompt('Jaką komendę mam wykonać?')
      .getResponse();
  },
};

// Register handlers and export the Lambda entry point.
exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    PlayIntentHandler,
    PauseIntentHandler,
    StopIntentHandler,
    NextIntentHandler,
    PreviousIntentHandler,
    VolumeUpIntentHandler,
    VolumeDownIntentHandler,
    LaunchAppIntentHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler
  )
  .addErrorHandlers(ErrorHandler)
  .lambda();