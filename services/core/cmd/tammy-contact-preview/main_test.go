package main

import (
	"bytes"
	"io"
	"strings"
	"testing"
)

func TestRun(t *testing.T) {
	const data = "external_id,name,role,abn,email\n007,Private,customer,,test@example.test\n"
	for _, tt := range []struct {
		name   string
		input  string
		status int
		output string
	}{
		{"distinct", data, 0, "{\"rows\":1,\"findings\":[]}\n"},
		{"review", data + "\n008,Private,supplier,,\n", 1, "{\"rows\":2,\"findings\":[{\"reason\":\"shared_name\",\"lines\":[2,4]}]}\n"},
		{"invalid", data + "007,Private,unknown,,\n", 2, ""},
	} {
		t.Run(tt.name, func(t *testing.T) {
			var stdout, stderr bytes.Buffer
			status := run(nil, strings.NewReader(tt.input), &stdout, &stderr)
			if status != tt.status || stdout.String() != tt.output || (stderr.Len() == 0) != (status != 2) ||
				strings.Contains(stderr.String(), "Private") || strings.Contains(stderr.String(), "007") {
				t.Fatalf("status %d, stdout %q, stderr %q", status, stdout.String(), stderr.String())
			}
		})
	}
	t.Run("no commit option", func(t *testing.T) {
		if status := run([]string{"--commit"}, strings.NewReader(data), io.Discard, io.Discard); status != 2 {
			t.Fatalf("status %d; want invalid invocation", status)
		}
	})
}

type brokenOutput struct{}

func (brokenOutput) Write([]byte) (int, error) { return 0, io.ErrClosedPipe }

func TestBrokenOutput(t *testing.T) {
	reader := strings.NewReader("external_id,name,role,abn,email\n007,Private,customer,,\n")
	if status := run(nil, reader, brokenOutput{}, io.Discard); status != 2 {
		t.Fatalf("status %d; want write failure", status)
	}
}
