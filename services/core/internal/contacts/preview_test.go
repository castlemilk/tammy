package contacts

import (
	"errors"
	"io"
	"reflect"
	"strings"
	"testing"
	"testing/iotest"
)

const header = "external_id,name,role,abn,email\n"

func TestPreviewCSV(t *testing.T) {
	// An ID may disagree with another signal. Keep every candidate, not
	// just the first match, and do not turn this chain into one contact.
	input := "\ufeff" + header +
		"001,\"North, Café\",customer,10 000 000 000,office@example.test\r\n" +
		"1,\"NORTH,  Cafe\u0301\",supplier,10000000000,\r\n" +
		"001,Elsewhere,both,,office@EXAMPLE.TEST\r\n" +
		"xyz,Elsewhere,supplier,,\r\n" +
		"abc,Other,customer,,office@example.test\r\n"
	want := Preview{Rows: 5, Findings: []Finding{
		{Reason: "duplicate_external_id", Lines: []int{2, 4}},
		{Reason: "shared_abn", Lines: []int{2, 3}},
		{Reason: "shared_email", Lines: []int{2, 4, 6}},
		{Reason: "shared_name", Lines: []int{2, 3}},
		{Reason: "shared_name", Lines: []int{4, 5}},
	}}
	for range 3 {
		got, err := PreviewCSV(strings.NewReader(input))
		if err != nil || !reflect.DeepEqual(got, want) {
			t.Fatalf("preview = %+v, %v; want %+v", got, err, want)
		}
	}
}

func TestPreviewCSVPreservesSourceIdentityAndIgnoresEmptyKeys(t *testing.T) {
	input := header + "01,North-A,customer,,\n1,North A,supplier,,\nA,South,both,,\na,West,customer,,\n"
	got, err := PreviewCSV(strings.NewReader(input))
	if err != nil || got.Rows != 4 || len(got.Findings) != 0 {
		t.Fatalf("preview = %+v, %v", got, err)
	}
}

func TestPreviewCSVRejectsWholeBatch(t *testing.T) {
	valid := header + "123,Private example,supplier,,private@example.test\n"
	for name, input := range map[string]string{
		"empty":              "",
		"no contacts":        header,
		"repeated column":    "external_id,name,role,name,email\n123,Private example,supplier,,\n",
		"unsupported column": "external_id,name,role,abn,email,ignored\n123,Private example,both,,,\n",
		"missing field":      valid + "123,Private example,both,\n",
		"bad quote":          valid + "123,\"Private example,both,,\n",
		"missing source":     valid + " ,Private example,both,,\n",
		"missing name":       valid + "123, ,supplier,,\n",
		"invalid role":       valid + "123,Private example,unknown,,\n",
		"abn checksum":       valid + "123,Private example,customer,10000000001,\n",
		"invalid encoding":   valid + "123,Private example\xff,both,,\n",
		"control":            valid + "123,Private example\x00,both,,\n",
		"row limit":          header + strings.Repeat("123,Private example,both,,\n", maxRows+1),
		"byte limit":         valid + strings.Repeat("\n", maxBytes),
	} {
		t.Run(name, func(t *testing.T) {
			got, err := PreviewCSV(strings.NewReader(input))
			if err == nil || !reflect.DeepEqual(got, Preview{}) || strings.Contains(err.Error(), "Private") {
				t.Fatalf("expected safe failure without partial results; got %+v, %v", got, err)
			}
		})
	}
	t.Run("read failure", func(t *testing.T) {
		in := io.MultiReader(strings.NewReader(valid), iotest.ErrReader(errors.New("private error")))
		if got, err := PreviewCSV(in); err == nil || !reflect.DeepEqual(got, Preview{}) || strings.Contains(err.Error(), "private") {
			t.Fatalf("expected safe failure; got %+v, %v", got, err)
		}
	})
}

func TestPreviewCSVDenseMatches(t *testing.T) {
	input := header + strings.Repeat("123,Example,both,10000000000,test@example.test\n", maxRows)
	got, err := PreviewCSV(strings.NewReader(input))
	if err != nil || got.Rows != maxRows || len(got.Findings) != 4 {
		t.Fatalf("expected one group per key: %d rows, %d groups, %v", got.Rows, len(got.Findings), err)
	}
	for _, f := range got.Findings {
		if len(f.Lines) != maxRows || f.Lines[0] != 2 || f.Lines[maxRows-1] != maxRows+1 {
			t.Fatalf("truncated or unordered %s group", f.Reason)
		}
	}
}
