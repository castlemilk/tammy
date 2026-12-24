// Package contacts previews mapped contact identities without touching a workspace.
package contacts

import (
	"bytes"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/tammyapp/tammy/services/core/internal/platform/abn"
	"golang.org/x/text/cases"
	"golang.org/x/text/unicode/norm"
)

const (
	maxRows  = 1000
	maxBytes = 1 << 20
)

// Preview contains only row counts and source locations, never contact data.
type Preview struct {
	Rows     int       `json:"rows"`
	Findings []Finding `json:"findings"`
}

// Finding identifies a repeated key. Lines are 1-based CSV starting lines.
// A line can occur in several groups; no group is an instruction to merge.
type Finding struct {
	Reason string `json:"reason"`
	Lines  []int  `json:"lines"`
}

// PreviewCSV compares one organisation's mapped contacts from one source.
// It does not read the register or create contacts. Any malformed record
// invalidates the entire preview, including earlier findings.
func PreviewCSV(src io.Reader) (Preview, error) {
	data, err := io.ReadAll(io.LimitReader(src, maxBytes+1))
	if err != nil || len(data) > maxBytes || !utf8.Valid(data) {
		return Preview{}, errors.New("contacts: expected readable UTF-8 CSV of at most 1 MiB")
	}
	reader := csv.NewReader(bytes.NewReader(bytes.TrimPrefix(data, []byte("\ufeff"))))
	header, err := reader.Read()
	if err != nil || !slices.Equal(header, []string{"external_id", "name", "role", "abn", "email"}) {
		return Preview{}, errors.New("contacts: expected columns external_id,name,role,abn,email in that order")
	}

	// Group each signal independently. A shared mailbox does not imply a
	// shared identity, nor do compatible roles imply distinct people.
	ids, abns, emails, names := groups{}, groups{}, groups{}, groups{}
	result := Preview{Findings: []Finding{}}
	for {
		row, err := reader.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return Preview{}, fmt.Errorf("contacts: malformed CSV at data record %d", result.Rows+1)
		}
		if result.Rows == maxRows {
			return Preview{}, fmt.Errorf("contacts: more than %d records", maxRows)
		}
		line, _ := reader.FieldPos(0)
		for i, value := range row {
			if strings.IndexFunc(value, unicode.IsControl) >= 0 {
				return Preview{}, fmt.Errorf("contacts: control character on line %d", line)
			}
			row[i] = strings.TrimSpace(value)
		}
		id, name, role := row[0], normalize(row[1]), row[2]
		if id == "" || name == "" || (role != "customer" && role != "supplier" && role != "both") {
			return Preview{}, fmt.Errorf("contacts: expected external ID, name and customer/supplier/both role on line %d", line)
		}
		number := strings.Join(strings.Fields(row[3]), "")
		if number != "" && !abn.Valid(number) {
			return Preview{}, fmt.Errorf("contacts: invalid ABN on line %d", line)
		}
		ids.add(id, line)
		abns.add(number, line)
		emails.add(normalize(row[4]), line)
		names.add(name, line)
		result.Rows++
	}
	if result.Rows == 0 {
		return Preview{}, errors.New("contacts: no contact records")
	}
	result.Findings = ids.appendFindings(result.Findings, "duplicate_external_id")
	result.Findings = abns.appendFindings(result.Findings, "shared_abn")
	result.Findings = emails.appendFindings(result.Findings, "shared_email")
	result.Findings = names.appendFindings(result.Findings, "shared_name")
	return result, nil
}

// Match the purchase supplier-name fallback without changing opaque source IDs.
func normalize(value string) string {
	value = norm.NFKC.String(cases.Fold().String(norm.NFKC.String(value)))
	return strings.Join(strings.Fields(value), " ")
}

// One group per key instead of all pairs, even for a shared mailbox.
type groups map[string][]int

func (g groups) add(key string, line int) {
	if key != "" {
		g[key] = append(g[key], line)
	}
}

func (g groups) appendFindings(dst []Finding, reason string) []Finding {
	start := len(dst)
	for _, lines := range g {
		if len(lines) > 1 {
			dst = append(dst, Finding{Reason: reason, Lines: lines})
		}
	}
	slices.SortFunc(dst[start:], func(a, b Finding) int { return a.Lines[0] - b.Lines[0] })
	return dst
}
