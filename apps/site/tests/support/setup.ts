import { configure } from "@testing-library/react";

// findBy* and waitFor give up after one second by default, which a busy runner can miss.
configure({ asyncUtilTimeout: 10_000 });
