# Rework Management

[Português (Brasil)](README.pt-BR.md) · [Automated checks](https://github.com/pedrodenadai29/gestao-de-retrabalho/actions) · [Visual portfolio](https://github.com/pedrodenadai29/pedrodenadai29/blob/main/docs/portfolio-previews.md)

## Overview

Web portfolio application for registering, tracking and organizing industrial rework requests through analysis, order implementation and return to production.

## Features

- Request registration, lookup, filters and status tracking.
- Workflow for analysis, order implementation and return to production.
- Voice-assisted data entry and filtering where supported; geographic visualization of fictional units.
- Individual local-browser persistence.

## Visual demonstration

![Rework management — local navigation](docs/demo-preview.jpg)

Reviewed initial navigation interface without operational records.

## Technology stack

HTML, CSS, JavaScript, localStorage/sessionStorage, Web Speech API, Web Workers and local geographic assets.

## Installation and usage

On Windows, run `INICIAR-TESTE-LOCAL.bat`. The local server binds to `127.0.0.1`.

## Data, security and limitations

The public unit and contact catalog is synthetic. There is no backend or multi-user synchronization in this version. Demo authentication in the browser is not secure server-side access control. Do not enter real employee, production-order or confidential operational data.

## Project documentation

[Project context](PROJECT_CONTEXT.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

The original Portuguese documentation is preserved in [README.pt-BR.md](README.pt-BR.md), including additional configuration details and limitations.
