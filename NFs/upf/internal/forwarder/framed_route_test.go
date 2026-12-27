package forwarder

import (
	"testing"

	"github.com/free5gc/go-gtp5gnl"
	"github.com/khirono/go-nl"
	"github.com/stretchr/testify/require"
	"github.com/wmnsk/go-pfcp/ie"
)

func TestFramedRouteNestedWireV1(t *testing.T) {
	for _, value := range []string{"192.168.10.0/24", "192.168.10.11/24 0.0.0.0 1"} {
		g := new(Gtp5g)
		attrs, err := g.newPdi(ie.NewPDI(ie.NewSourceInterface(ie.SrcInterfaceAccess), ie.NewFramedRoute(value)))
		require.NoError(t, err)
		require.Len(t, attrs, 2)
		attr := attrs[1]
		require.EqualValues(t, gtp5gnl.PDI_FRAMED_ROUTE, attr.Type)
		wire := make([]byte, attr.Len())
		_, err = attr.Encode(wire)
		require.NoError(t, err)
		hdr, n, err := nl.DecodeAttrHdr(wire)
		require.NoError(t, err)
		require.True(t, hdr.Nested())
		require.Equal(t, gtp5gnl.PDI_FRAMED_ROUTE, hdr.MaskedType())
		child, size, err := nl.DecodeAttrHdr(wire[n:])
		require.NoError(t, err)
		require.Equal(t, 1, child.MaskedType())
		require.Equal(t, []byte("192.168.10.0/24\x00"), wire[n+size:n+int(child.Len)])
	}
}

func TestFramedRouteRejectsMalformedV1(t *testing.T) {
	for _, value := range []string{"", "bad", "0.0.0.0/0", "::/0", "2001:db8::/64", "127.0.0.0/8", "224.0.0.0/4",
		"192.168.10.0/24\x00", "192.168.10.0/24 10.60.0.10 1", "192.168.10.0/24 0.0.0.0", "192.168.10.0/24 0.0.0.0 2"} {
		t.Run(value, func(t *testing.T) {
			attrs, err := new(Gtp5g).newPdi(ie.NewPDI(ie.NewSourceInterface(ie.SrcInterfaceAccess), ie.NewFramedRoute(value)))
			require.Error(t, err)
			require.Nil(t, attrs, "do not return partially built attributes")
		})
	}
	attrs, err := new(Gtp5g).newPdi(ie.NewPDI(ie.NewFramedRoute("192.168.10.0/24"), ie.NewFramedRoute("192.168.20.0/24")))
	require.Error(t, err)
	require.Nil(t, attrs)
}

func TestFramedRouteAbsentV1(t *testing.T) {
	attrs, err := new(Gtp5g).newPdi(ie.NewPDI(ie.NewSourceInterface(ie.SrcInterfaceAccess)))
	require.NoError(t, err)
	require.Len(t, attrs, 1)
	require.EqualValues(t, gtp5gnl.PDI_SRC_INTF, attrs[0].Type)
}
