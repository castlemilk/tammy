// Command tammy-contact-preview checks a single mapped CSV on stdin.
// It has no workspace access, file output, merge or commit mode.
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"os"

	"github.com/tammyapp/tammy/services/core/internal/contacts"
)

func main() {
	os.Exit(run(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}

func run(args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	if len(args) != 0 {
		_, _ = fmt.Fprintln(stderr, "usage: tammy-contact-preview < mapped-contacts.csv")
		return 2
	}
	preview, err := contacts.PreviewCSV(stdin)
	if err != nil {
		_, _ = fmt.Fprintln(stderr, err)
		return 2
	}
	if err := json.NewEncoder(stdout).Encode(preview); err != nil {
		_, _ = fmt.Fprintln(stderr, "contacts: unable to write preview")
		return 2
	}
	if len(preview.Findings) != 0 {
		return 1
	}
	return 0
}
